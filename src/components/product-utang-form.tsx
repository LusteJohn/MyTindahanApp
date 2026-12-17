import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  LocalizedImage as Image,
  LocalizedPressable as Pressable,
} from "@/components/localized-controls";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
import { useAppLanguage } from "@/components/app-language-provider";
import { SafeAreaView } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import {
  createAdaptiveStyles,
  MaxContentWidth,
  StoreColors,
} from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { resolveProductImageSource } from "@/constants/product-images";
import { routes } from "@backend/routes";
import type { Customer } from "@backend/models/Customer";
import type { CustomerGroup } from "@backend/models/CustomerGroup";
import type { Inventory } from "@backend/models/Inventory";
import type { Product } from "@backend/models/Product";

type DebtType = "INDIVIDUAL" | "COMMON";
type UtangStep = 1 | 2 | 3;

type UtangReceipt = {
  reference: string;
  customerName: string;
  customerCode: string | null;
  contactNumber: string | null;
  debtType: DebtType;
  groupName: string | null;
  participants: string[];
  date: string;
  sourceReference: string | null;
  description: string | null;
  items: {
    name: string;
    quantity: number;
    unit: string;
    unitPriceCentavos: number;
    lineTotalCentavos: number;
  }[];
  totalCentavos: number;
};

export function ProductUtangForm({
  customers,
  groups,
  products,
  inventory,
  onClose,
  onSaved,
}: {
  customers: Customer[];
  groups: CustomerGroup[];
  products: Product[];
  inventory: Inventory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  useColorScheme();
  const { language } = useAppLanguage();
  const [step, setStep] = useState<UtangStep>(1);
  const [debtType, setDebtType] = useState<DebtType>("INDIVIDUAL");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [payerId, setPayerId] = useState<number | null>(null);
  const [groupMembers, setGroupMembers] = useState<Customer[]>([]);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const obligationDate = getTodayDateInput();
  const [sourceReference, setSourceReference] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<UtangReceipt | null>(null);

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
  const selectedCustomer = customers.find(
    (customer) => customer.id === responsibleCustomerId,
  );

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

  function handleNext() {
    setError(null);
    if (step === 1) {
      if (responsibleCustomerId == null) {
        setError("Choose a responsible debtor");
        return;
      }
      if (debtType === "COMMON" && groupId == null) {
        setError("Choose a customer group");
        return;
      }
      if (debtType === "COMMON" && groupMembers.length === 0) {
        setError("Choose a customer group with members");
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (cart.length === 0) {
        setError("Add at least one product");
        return;
      }
      setStep(3);
    }
  }

  async function handleSave() {
    setError(null);
    if (responsibleCustomerId == null) {
      setError("Choose a responsible debtor");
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
    const debtDate = parseDateInput(obligationDate);
    if (!debtDate) {
      setError("Enter a valid date using YYYY-MM-DD.");
      return;
    }

    setSaving(true);
    try {
      const result = await routes.debtLedger.create({
        customer_id: responsibleCustomerId,
        debt_type: debtType,
        group_id: debtType === "COMMON" ? groupId : null,
        obligation_date: obligationDate,
        source_reference: sourceReference.trim() || null,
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
      setReceipt({
        reference: `CR-${String(result.data).padStart(6, "0")}`,
        customerName: selectedCustomer
          ? `${selectedCustomer.first_name} ${selectedCustomer.last_name}`.trim()
          : "Responsible debtor",
        customerCode: selectedCustomer?.customer_code ?? null,
        contactNumber: selectedCustomer?.contact_number ?? null,
        debtType,
        groupName:
          debtType === "COMMON"
            ? groups.find((group) => group.id === groupId)?.group_name ?? null
            : null,
        participants:
          debtType === "COMMON"
            ? groupMembers
                .filter((member) => member.id !== responsibleCustomerId)
                .map((member) =>
                `${member.first_name} ${member.last_name}`.trim(),
                )
            : [],
        date: obligationDate,
        sourceReference: sourceReference.trim() || null,
        description: description.trim() || null,
        items: cart.map(({ product, quantity }) => {
          const unitPriceCentavos = Math.round(
            product.selling_price * 100,
          );
          return {
            name: product.product_name,
            quantity,
            unit: product.unit,
            unitPriceCentavos,
            lineTotalCentavos: Math.round(unitPriceCentavos * quantity),
          };
        }),
        totalCentavos,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={["top"]} style={styles.headerSafe}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.backButton}>
            <ThemedText type="smallBold" style={styles.backText}>
              Back
            </ThemedText>
          </Pressable>
          <ThemedText type="subtitle" style={styles.headerTitle}>
            New customer utang
          </ThemedText>
          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>
      <SafeAreaView style={styles.sheet} edges={["bottom"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <UtangStepProgress step={step} />

          {step === 1 ? (
            <>
              <StepHeading
                title="Choose the responsible debtor"
                subtitle="Select who owes the full balance."
              />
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
                  translate={false}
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
                Responsible debtor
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
                          translate={false}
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
                Only the selected debtor owes this balance. Other group
                members are participants only.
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
                          translate={false}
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
                  Responsible debtor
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
            </>
          ) : null}

          {step === 2 ? (
            <>
              <StepHeading
                title="Select products"
                subtitle="Add the items and quantities the customer is taking."
              />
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
                const imageSource = resolveProductImageSource(
                  product.image_uri,
                );
                return (
                  <View key={product.id} style={styles.productRow}>
                    {imageSource ? (
                      <Image
                        source={imageSource}
                        accessibilityLabel={`${product.product_name} image`}
                        resizeMode="contain"
                        style={styles.productImage}
                      />
                    ) : (
                      <View style={styles.productImagePlaceholder}>
                        <ThemedText
                          type="smallBold"
                          style={styles.productImagePlaceholderText}>
                          {product.product_name.slice(0, 1)}
                        </ThemedText>
                      </View>
                    )}
                    <View style={styles.productInfo}>
                      <ThemedText
                        type="smallBold"
                        style={styles.productName}
                        translate={false}>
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
            </>
          ) : null}

          {step === 3 ? (
            <>
              <StepHeading
                title="Confirm the utang"
                subtitle="Review the debtor, date, items, total, and stock impact before saving."
              />
              <View style={styles.reviewCustomerCard}>
                <ThemedText type="small" style={styles.muted}>
                  Responsible debtor
                </ThemedText>
                <ThemedText
                  type="smallBold"
                  style={styles.reviewCustomerName}
                  translate={false}>
                  {selectedCustomer
                    ? `${selectedCustomer.first_name} ${selectedCustomer.last_name}`
                    : "Select a responsible debtor"}
                </ThemedText>
                {debtType === "COMMON" ? (
                  <>
                    <ThemedText type="small" style={styles.muted}>
                      Common ·{" "}
                      {groups.find((group) => group.id === groupId)?.group_name}
                    </ThemedText>
                    <ThemedText type="small" style={styles.muted}>
                      Other participants (not liable):{" "}
                      {groupMembers
                        .filter((member) => member.id !== responsibleCustomerId)
                        .map((member) =>
                          `${member.first_name} ${member.last_name}`.trim(),
                        )
                        .join(", ") || "None"}
                    </ThemedText>
                  </>
                ) : null}
                {description.trim() ? (
                  <ThemedText type="small" style={styles.muted}>
                    Note: {description.trim()}
                  </ThemedText>
                ) : null}
              </View>

              <View style={styles.reviewItems}>
                <ThemedText type="smallBold" style={styles.label}>
                  Products ({cart.length})
                </ThemedText>
                {cart.map(({ product, quantity }) => {
                  const imageSource = resolveProductImageSource(
                    product.image_uri,
                  );
                  const unitPriceCentavos = Math.round(
                    product.selling_price * 100,
                  );

                  return (
                    <View key={product.id} style={styles.reviewItem}>
                      {imageSource ? (
                        <Image
                          source={imageSource}
                          accessibilityLabel={`${product.product_name} image`}
                          resizeMode="contain"
                          style={styles.reviewImage}
                        />
                      ) : (
                        <View style={styles.reviewImagePlaceholder}>
                          <ThemedText
                            type="smallBold"
                            style={styles.productImagePlaceholderText}>
                            {product.product_name.slice(0, 1)}
                          </ThemedText>
                        </View>
                      )}
                      <View style={styles.reviewItemCopy}>
                        <ThemedText
                          type="smallBold"
                          style={styles.productName}
                          translate={false}>
                          {product.product_name}
                        </ThemedText>
                        <ThemedText type="small" style={styles.muted}>
                          {quantity} {product.unit} ×{" "}
                          {formatPesos(unitPriceCentavos)}
                        </ThemedText>
                        <ThemedText
                          type="small"
                          style={[
                            styles.reviewStockImpact,
                            (stockByProduct.get(product.id) ?? 0) -
                              quantity <
                              0 && styles.reviewStockShortfall,
                          ]}>
                          Stock: {stockByProduct.get(product.id) ?? 0} →{" "}
                          {(stockByProduct.get(product.id) ?? 0) - quantity}{" "}
                          {product.unit}
                        </ThemedText>
                      </View>
                      <ThemedText
                        type="smallBold"
                        style={styles.reviewItemAmount}>
                        {formatPesos(
                          Math.round(unitPriceCentavos * quantity),
                        )}
                      </ThemedText>
                    </View>
                  );
                })}
              </View>

              <View style={styles.totalCard}>
                <ThemedText type="small" style={styles.muted}>
                  Total utang
                </ThemedText>
                <ThemedText type="subtitle" style={styles.total}>
                  {formatPesos(totalCentavos)}
                </ThemedText>
                <ThemedText type="small" style={styles.muted}>
                  Stock will be reduced after you approve and save.
                </ThemedText>
              </View>

              <View style={styles.field}>
                <ThemedText type="smallBold" style={styles.label}>
                  Transaction date
                </ThemedText>
                <ThemedText type="smallBold" style={styles.reviewCustomerName}>
                  {formatDateInput(obligationDate, language)}
                </ThemedText>
              </View>

              <View style={styles.field}>
                <ThemedText type="smallBold" style={styles.label}>
                  Source / reference (optional)
                </ThemedText>
                <TextInput
                  value={sourceReference}
                  onChangeText={setSourceReference}
                  placeholder="Receipt, invoice, or paper-ledger reference"
                  placeholderTextColor={StoreColors.muted}
                  maxLength={100}
                  style={styles.input}
                />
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
              maxLength={280}
              style={styles.input}
            />
              </View>
            </>
          ) : null}

          {error ? (
            <ThemedText type="small" style={styles.error}>
              {error}
            </ThemedText>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={() => {
              setError(null);
              if (step === 1) onClose();
              else setStep(step === 3 ? 2 : 1);
            }}
            style={styles.cancelButton}>
            <ThemedText type="smallBold" style={styles.cancelText}>
              {step === 1 ? "Cancel" : "Back"}
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={step === 3 ? handleSave : handleNext}
            disabled={saving}
            style={[styles.saveButton, saving && styles.disabled]}>
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <ThemedText type="smallBold" style={styles.saveText}>
                {step === 1
                  ? "Continue"
                  : step === 2
                    ? "Review utang"
                    : "Approve & save"}
              </ThemedText>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
      <UtangReceiptModal
        receipt={receipt}
        onDone={() => {
          setReceipt(null);
          onSaved();
        }}
      />
    </ThemedView>
  );
}

function UtangStepProgress({ step }: { step: UtangStep }) {
  const steps = ["Debtor", "Products", "Confirm"];
  return (
    <View style={styles.progressWrap}>
      <ThemedText type="smallBold" style={styles.progressEyebrow}>
        STEP {step} OF 3
      </ThemedText>
      <View style={styles.progressRow}>
        {steps.map((label, index) => {
          const number = index + 1;
          const complete = number <= step;
          return (
            <View key={label} style={styles.progressStep}>
              <View
                style={[
                  styles.progressTrack,
                  complete && styles.progressTrackActive,
                ]}
              />
              <ThemedText
                type="small"
                style={[
                  styles.progressLabel,
                  number === step && styles.progressLabelCurrent,
                ]}>
                {label}
              </ThemedText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function StepHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.stepHeading}>
      <ThemedText type="subtitle" style={styles.stepTitle}>
        {title}
      </ThemedText>
      <ThemedText type="small" style={styles.muted}>
        {subtitle}
      </ThemedText>
    </View>
  );
}

function UtangReceiptModal({
  receipt,
  onDone,
}: {
  receipt: UtangReceipt | null;
  onDone: () => void;
}) {
  const { language } = useAppLanguage();
  return (
    <Modal
      visible={receipt != null}
      transparent
      animationType="fade"
      onRequestClose={onDone}>
      <View style={styles.receiptBackdrop}>
        <SafeAreaView style={styles.receiptSafeArea}>
          <View style={styles.receiptCard}>
            <ScrollView
              contentContainerStyle={styles.receiptContent}
              showsVerticalScrollIndicator={false}>
              <View style={styles.receiptBrand}>
                <ThemedText type="smallBold" style={styles.receiptEyebrow}>
                  MYTINDahan · CUSTOMER CREDIT
                </ThemedText>
                <ThemedText type="subtitle" style={styles.receiptTitle}>
                  Utang approved
                </ThemedText>
                <ThemedText type="small" style={styles.receiptApprovedText}>
                  Utang recorded successfully
                </ThemedText>
                <ThemedText type="small" style={styles.muted}>
                  {receipt?.date
                    ? formatDateInput(receipt.date, language)
                    : null}
                </ThemedText>
              </View>

              <View style={styles.receiptMeta}>
                <ReceiptDetail label="Receipt" value={receipt?.reference} />
                <ReceiptDetail
                  label="Responsible debtor"
                  value={receipt?.customerName}
                />
                {receipt?.customerCode ? (
                  <ReceiptDetail
                    label="Customer code"
                    value={receipt.customerCode}
                  />
                ) : null}
                {receipt?.contactNumber ? (
                  <ReceiptDetail
                    label="Contact"
                    value={receipt.contactNumber}
                  />
                ) : null}
                {receipt?.sourceReference ? (
                  <ReceiptDetail
                    label="Source / reference"
                    value={receipt.sourceReference}
                  />
                ) : null}
                <ReceiptDetail
                  label="Utang type"
                  value={
                    receipt?.debtType === "COMMON"
                      ? "Common"
                      : "Individual"
                  }
                />
                {receipt?.groupName ? (
                  <ReceiptDetail label="Group" value={receipt.groupName} />
                ) : null}
                {receipt?.participants.length ? (
                  <ReceiptDetail
                    label="Other participants (not liable)"
                    value={receipt.participants.join(", ")}
                  />
                ) : null}
              </View>

              <View style={styles.receiptDivider} />
              <View style={styles.receiptItemsHeader}>
                <ThemedText type="smallBold" style={styles.receiptSectionTitle}>
                  ITEMS
                </ThemedText>
                <ThemedText type="smallBold" style={styles.receiptSectionTitle}>
                  AMOUNT
                </ThemedText>
              </View>
              {receipt?.items.map((item, index) => (
                <View
                  key={`${item.name}-${index}`}
                  style={styles.receiptItem}>
                  <View style={styles.receiptItemCopy}>
                    <ThemedText
                      type="smallBold"
                      style={styles.receiptItemName}
                      translate={false}>
                      {item.name}
                    </ThemedText>
                    <ThemedText type="small" style={styles.muted}>
                      {item.quantity} {item.unit} ×{" "}
                      {formatPesos(item.unitPriceCentavos)}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallBold" style={styles.receiptAmount}>
                    {formatPesos(item.lineTotalCentavos)}
                  </ThemedText>
                </View>
              ))}

              {receipt?.description ? (
                <View style={styles.receiptNote}>
                  <ThemedText type="smallBold" style={styles.receiptItemName}>
                    Note
                  </ThemedText>
                  <ThemedText type="small" style={styles.muted}>
                    {receipt.description}
                  </ThemedText>
                </View>
              ) : null}

              <View style={styles.receiptDivider} />
              <View style={styles.receiptTotalRow}>
                <ThemedText type="smallBold" style={styles.receiptTotalLabel}>
                  TOTAL UTANG
                </ThemedText>
                <ThemedText type="subtitle" style={styles.receiptTotal}>
                  {formatPesos(receipt?.totalCentavos ?? 0)}
                </ThemedText>
              </View>
              <ThemedText type="small" style={styles.receiptFooter}>
                Keep this receipt for your records.
              </ThemedText>
            </ScrollView>

            <Pressable
              accessibilityRole="button"
              onPress={onDone}
              style={styles.receiptDoneButton}>
              <ThemedText type="smallBold" style={styles.receiptDoneText}>
                Done
              </ThemedText>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function ReceiptDetail({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  if (!value) return null;
  return (
    <View style={styles.receiptDetail}>
      <ThemedText type="small" style={styles.muted}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.receiptItemName}>
        {value}
      </ThemedText>
    </View>
  );
}

function formatPesos(centavos: number) {
  return `₱${(centavos / 100).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getTodayDateInput(): string {
  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseDateInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 12);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatDateInput(value: string, language: "en" | "tl"): string {
  const date = parseDateInput(value);
  if (!date) return value;
  return date.toLocaleDateString(language === "tl" ? "tl-PH" : "en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const styles = createAdaptiveStyles({
  container: { flex: 1, backgroundColor: StoreColors.background },
  headerSafe: { backgroundColor: StoreColors.header },
  header: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
    backgroundColor: StoreColors.header,
  },
  backButton: {
    width: 48,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: StoreColors.surface,
  },
  backText: { color: StoreColors.primary },
  headerTitle: {
    flex: 1,
    color: StoreColors.ink,
    fontWeight: "800",
    textAlign: "center",
  },
  headerSpacer: { width: 48 },
  sheet: {
    flex: 1,
    backgroundColor: StoreColors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  content: { padding: 18, gap: 14 },
  progressWrap: { gap: 8, paddingBottom: 4 },
  progressEyebrow: {
    color: StoreColors.primary,
    fontSize: 10,
    letterSpacing: 1,
  },
  progressRow: { flexDirection: "row", gap: 8 },
  progressStep: { flex: 1, gap: 6 },
  progressTrack: {
    height: 5,
    borderRadius: 4,
    backgroundColor: StoreColors.line,
  },
  progressTrackActive: { backgroundColor: StoreColors.primary },
  progressLabel: { color: StoreColors.muted, fontSize: 11 },
  progressLabelCurrent: { color: StoreColors.primary, fontWeight: "700" },
  stepHeading: { gap: 4, paddingVertical: 2 },
  stepTitle: { color: StoreColors.ink, fontWeight: "800" },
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
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
  },
  productImage: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: StoreColors.surface,
  },
  productImagePlaceholder: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: StoreColors.greenSoft,
  },
  productImagePlaceholderText: {
    color: StoreColors.primary,
    fontSize: 18,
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
  reviewCustomerCard: {
    padding: 14,
    gap: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  reviewCustomerName: { color: StoreColors.ink, fontSize: 16 },
  reviewItems: { gap: 10 },
  reviewItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
  },
  reviewImage: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: StoreColors.surface,
  },
  reviewImagePlaceholder: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: StoreColors.greenSoft,
  },
  reviewItemCopy: { flex: 1, gap: 3 },
  reviewStockImpact: { color: StoreColors.muted },
  reviewStockShortfall: { color: StoreColors.red, fontWeight: "700" },
  reviewItemAmount: { color: StoreColors.ink },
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
  receiptBackdrop: {
    flex: 1,
    justifyContent: "center",
    padding: 18,
    backgroundColor: "rgba(19, 34, 28, 0.58)",
  },
  receiptSafeArea: {
    maxHeight: "92%",
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  receiptCard: {
    overflow: "hidden",
    borderRadius: 24,
    backgroundColor: StoreColors.background,
  },
  receiptContent: { padding: 22, gap: 14 },
  receiptBrand: { alignItems: "center", gap: 5, paddingBottom: 4 },
  receiptEyebrow: {
    color: StoreColors.primary,
    fontSize: 10,
    letterSpacing: 1,
  },
  receiptTitle: { color: StoreColors.ink, fontWeight: "800" },
  receiptApprovedText: {
    color: StoreColors.primary,
    fontWeight: "700",
  },
  receiptMeta: { gap: 9 },
  receiptDetail: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  receiptDivider: {
    width: "100%",
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: StoreColors.line,
  },
  receiptItemsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  receiptSectionTitle: {
    color: StoreColors.muted,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  receiptItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  receiptItemCopy: { flex: 1, gap: 3 },
  receiptItemName: { color: StoreColors.ink },
  receiptAmount: { color: StoreColors.ink },
  receiptNote: { gap: 4 },
  receiptTotalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  receiptTotalLabel: { color: StoreColors.ink, letterSpacing: 0.5 },
  receiptTotal: {
    color: StoreColors.primary,
    fontWeight: "800",
    fontSize: 24,
  },
  receiptFooter: { color: StoreColors.muted, textAlign: "center" },
  receiptDoneButton: {
    alignItems: "center",
    marginHorizontal: 20,
    marginBottom: 18,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: StoreColors.primary,
  },
  receiptDoneText: { color: "#FFFFFF" },
});
