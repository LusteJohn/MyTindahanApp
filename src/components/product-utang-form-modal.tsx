import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, StoreColors } from "@/constants/theme";
import { routes } from "@backend/routes";
import type { Customer } from "@backend/models/Customer";
import type { CustomerGroup } from "@backend/models/CustomerGroup";
import type { Inventory } from "@backend/models/Inventory";
import type { Product } from "@backend/models/Product";

type DebtType = "INDIVIDUAL" | "COMMON";

export function ProductUtangFormModal({
  visible,
  customers,
  groups,
  products,
  inventory,
  onClose,
  onSaved,
}: {
  visible: boolean;
  customers: Customer[];
  groups: CustomerGroup[];
  products: Product[];
  inventory: Inventory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [debtType, setDebtType] = useState<DebtType>("INDIVIDUAL");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [payerId, setPayerId] = useState<number | null>(null);
  const [groupMembers, setGroupMembers] = useState<Customer[]>([]);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasVisible, setWasVisible] = useState(false);

  if (visible && !wasVisible) {
    setWasVisible(true);
    setDebtType("INDIVIDUAL");
    setCustomerId(null);
    setGroupId(null);
    setPayerId(null);
    setGroupMembers([]);
    setQuantities({});
    setDescription("");
    setError(null);
  } else if (!visible && wasVisible) {
    setWasVisible(false);
  }

  const stockByProduct = new Map(
    inventory.map((item) => [item.product_id, item.quantity]),
  );
  const activeProducts = products.filter((product) => product.status === "active");
  const cart = activeProducts.flatMap((product) => {
    const quantity = Number(quantities[product.id] ?? 0);
    if (!Number.isFinite(quantity) || quantity <= 0) return [];
    return [{ product, quantity }];
  });
  const totalCentavos = cart.reduce(
    (total, item) =>
      total + Math.round(Math.round(item.product.selling_price * 100) * item.quantity),
    0,
  );
  const responsibleCustomerId =
    debtType === "INDIVIDUAL" ? customerId : payerId;

  async function selectGroup(id: number) {
    setGroupId(id);
    setPayerId(null);
    setGroupMembers([]);
    const result = await routes.customerGroups.getWithCustomers(id);
    if (result.ok) setGroupMembers(result.data.customers);
    else setError(result.error);
  }

  function changeQuantity(productId: number, value: string) {
    if (!/^\d*\.?\d*$/.test(value)) return;
    setQuantities((current) => ({ ...current, [productId]: value }));
  }

  function adjustQuantity(productId: number, delta: number) {
    const current = Number(quantities[productId] ?? 0);
    const next = Math.max(0, current + delta);
    setQuantities((items) => ({
      ...items,
      [productId]: next === 0 ? "" : String(next),
    }));
  }

  async function handleSave() {
    setError(null);
    if (responsibleCustomerId == null) {
      setError(
        debtType === "COMMON"
          ? "Choose the person responsible for collecting the full amount"
          : "Choose a customer",
      );
      return;
    }
    if (debtType === "COMMON" && groupId == null) {
      setError("Choose a customer group");
      return;
    }
    if (cart.length === 0) {
      setError("Add at least one product");
      return;
    }

    setSaving(true);
    try {
      const result = await routes.debtLedger.create({
        customer_id: responsibleCustomerId,
        debt_type: debtType,
        group_id: debtType === "COMMON" ? groupId : null,
        description: description.trim() || null,
        items: cart.map(({ product, quantity }) => ({
          product_id: product.id,
          quantity,
        })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <SafeAreaView edges={["top"]} style={styles.headerSafe}>
          <View style={styles.header}>
            <ThemedText type="subtitle" style={styles.headerTitle}>
              New customer utang
            </ThemedText>
          </View>
        </SafeAreaView>
        <SafeAreaView style={styles.sheet} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.typeRow}>
              {(["INDIVIDUAL", "COMMON"] as DebtType[]).map((type) => (
                <Pressable
                  key={type}
                  onPress={() => setDebtType(type)}
                  style={[
                    styles.typeButton,
                    debtType === type && styles.typeButtonActive,
                  ]}>
                  <ThemedText
                    type="smallBold"
                    style={{
                      color: debtType === type ? "#FFFFFF" : StoreColors.primary,
                    }}>
                    {type === "INDIVIDUAL" ? "One customer" : "Common"}
                  </ThemedText>
                </Pressable>
              ))}
            </View>

            {debtType === "INDIVIDUAL" ? (
              <View style={styles.field}>
                <ThemedText type="smallBold" style={styles.label}>
                  Customer
                </ThemedText>
                {customers.length === 0 ? (
                  <ThemedText type="small" style={styles.muted}>
                    Add a customer before recording utang.
                  </ThemedText>
                ) : (
                  <View style={styles.choiceList}>
                    {customers
                      .filter((customer) => customer.status === "active")
                      .map((customer) => (
                        <Pressable
                          key={customer.id}
                          onPress={() => setCustomerId(customer.id)}
                          style={[
                            styles.choice,
                            customerId === customer.id && styles.choiceActive,
                          ]}>
                          <ThemedText
                            type="smallBold"
                            style={{
                              color:
                                customerId === customer.id
                                  ? StoreColors.primary
                                  : StoreColors.ink,
                            }}>
                            {customer.first_name} {customer.last_name}
                          </ThemedText>
                          {customer.contact_number ? (
                            <ThemedText type="small" style={styles.muted}>
                              {customer.contact_number}
                            </ThemedText>
                          ) : null}
                        </Pressable>
                      ))}
                  </View>
                )}
              </View>
            ) : (
              <>
                <ThemedText type="small" style={styles.commonNote}>
                  Group members are recorded as participants. The selected
                  collector is responsible for the full balance.
                </ThemedText>
                <View style={styles.field}>
                  <ThemedText type="smallBold" style={styles.label}>
                    Customer group
                  </ThemedText>
                  {groups.length === 0 ? (
                    <ThemedText type="small" style={styles.muted}>
                      Create a group and add its members first.
                    </ThemedText>
                  ) : (
                    <View style={styles.chipRow}>
                      {groups.map((group) => (
                        <Pressable
                          key={group.id}
                          onPress={() => selectGroup(group.id)}
                          style={[
                            styles.chip,
                            groupId === group.id && styles.chipActive,
                          ]}>
                          <ThemedText
                            type="smallBold"
                            style={{
                              color:
                                groupId === group.id
                                  ? "#FFFFFF"
                                  : StoreColors.primary,
                            }}>
                            {group.group_name}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
                <View style={styles.field}>
                  <ThemedText type="smallBold" style={styles.label}>
                    Responsible collector
                  </ThemedText>
                  {groupMembers.length === 0 ? (
                    <ThemedText type="small" style={styles.muted}>
                      Select a group with members.
                    </ThemedText>
                  ) : (
                    <View style={styles.choiceList}>
                      {groupMembers.map((member) => (
                        <Pressable
                          key={member.id}
                          onPress={() => setPayerId(member.id)}
                          style={[
                            styles.choice,
                            payerId === member.id && styles.choiceActive,
                          ]}>
                          <ThemedText
                            type="smallBold"
                            style={{
                              color:
                                payerId === member.id
                                  ? StoreColors.primary
                                  : StoreColors.ink,
                            }}>
                            {member.first_name} {member.last_name}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              </>
            )}

            <View style={styles.field}>
              <ThemedText type="smallBold" style={styles.label}>
                Products and quantity
              </ThemedText>
              {activeProducts.length === 0 ? (
                <ThemedText type="small" style={styles.muted}>
                  Add active products before recording utang.
                </ThemedText>
              ) : (
                activeProducts.map((product) => {
                  const quantity = quantities[product.id] ?? "";
                  return (
                    <View key={product.id} style={styles.productRow}>
                      <View style={styles.productInfo}>
                        <ThemedText type="smallBold" style={styles.productName}>
                          {product.product_name}
                        </ThemedText>
                        <ThemedText type="small" style={styles.muted}>
                          {formatPesos(Math.round(product.selling_price * 100))}{" "}
                          / {product.unit} · Stock{" "}
                          {stockByProduct.get(product.id) ?? 0}
                        </ThemedText>
                      </View>
                      <Pressable
                        accessibilityLabel={`Remove one ${product.product_name}`}
                        onPress={() => adjustQuantity(product.id, -1)}
                        style={styles.quantityButton}>
                        <ThemedText type="smallBold" style={styles.quantityText}>
                          −
                        </ThemedText>
                      </Pressable>
                      <TextInput
                        accessibilityLabel={`${product.product_name} quantity`}
                        keyboardType="decimal-pad"
                        value={quantity}
                        onChangeText={(value) =>
                          changeQuantity(product.id, value)
                        }
                        placeholder="0"
                        placeholderTextColor={StoreColors.muted}
                        style={styles.quantityInput}
                      />
                      <Pressable
                        accessibilityLabel={`Add one ${product.product_name}`}
                        onPress={() => adjustQuantity(product.id, 1)}
                        style={styles.quantityButton}>
                        <ThemedText type="smallBold" style={styles.quantityText}>
                          +
                        </ThemedText>
                      </Pressable>
                    </View>
                  );
                })
              )}
            </View>

            <View style={styles.totalCard}>
              <ThemedText type="small" style={styles.muted}>
                {cart.length} product{cart.length === 1 ? "" : "s"} · Total
              </ThemedText>
              <ThemedText type="subtitle" style={styles.total}>
                {formatPesos(totalCentavos)}
              </ThemedText>
              <ThemedText type="small" style={styles.muted}>
                Stock will be reduced when this debt is saved.
              </ThemedText>
            </View>

            <View style={styles.field}>
              <ThemedText type="smallBold" style={styles.label}>
                Note (optional)
              </ThemedText>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Add a note about this purchase"
                placeholderTextColor={StoreColors.muted}
                style={styles.input}
              />
            </View>

            {error ? (
              <ThemedText type="small" style={styles.error}>
                {error}
              </ThemedText>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelButton}>
              <ThemedText type="smallBold" style={styles.cancelText}>
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={[styles.saveButton, saving && styles.disabled]}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ThemedText type="smallBold" style={styles.saveText}>
                  Save utang
                </ThemedText>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function formatPesos(centavos: number) {
  return `₱${(centavos / 100).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: StoreColors.background },
  headerSafe: { backgroundColor: StoreColors.header },
  header: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 36,
    backgroundColor: StoreColors.header,
  },
  headerTitle: { color: StoreColors.ink, fontWeight: "800" },
  sheet: {
    flex: 1,
    marginTop: -22,
    backgroundColor: StoreColors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  content: { padding: 18, gap: 14 },
  typeRow: { flexDirection: "row", gap: 10 },
  typeButton: {
    flex: 1,
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  typeButtonActive: {
    backgroundColor: StoreColors.primary,
    borderColor: StoreColors.primary,
  },
  field: { gap: 8 },
  label: { color: StoreColors.ink },
  muted: { color: StoreColors.muted },
  commonNote: {
    color: StoreColors.primary,
    padding: 12,
    borderRadius: 14,
    backgroundColor: StoreColors.greenSoft,
  },
  choiceList: { gap: 8 },
  choice: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
    gap: 2,
  },
  choiceActive: {
    borderColor: StoreColors.primary,
    backgroundColor: StoreColors.greenSoft,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  chipActive: {
    borderColor: StoreColors.primary,
    backgroundColor: StoreColors.primary,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
  },
  productInfo: { flex: 1, gap: 3 },
  productName: { color: StoreColors.ink },
  quantityButton: {
    width: 34,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: StoreColors.greenSoft,
  },
  quantityText: { color: StoreColors.primary, fontSize: 18 },
  quantityInput: {
    width: 48,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
    color: StoreColors.ink,
    textAlign: "center",
  },
  totalCard: {
    alignItems: "center",
    gap: 4,
    padding: 16,
    borderRadius: 18,
    backgroundColor: StoreColors.greenSoft,
  },
  total: { color: StoreColors.primary, fontSize: 28, fontWeight: "800" },
  input: {
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
    color: StoreColors.ink,
  },
  error: { color: StoreColors.red },
  footer: { flexDirection: "row", gap: 12, padding: 16 },
  cancelButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
  },
  cancelText: { color: StoreColors.primary },
  saveButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    borderRadius: 14,
    backgroundColor: StoreColors.primary,
  },
  saveText: { color: "#FFFFFF" },
  disabled: { opacity: 0.6 },
});
