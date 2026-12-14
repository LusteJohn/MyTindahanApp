import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import {
  BottomTabInset,
  MaxContentWidth,
  StoreColors,
} from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { StoreHeader } from "@/components/store-header";
import { routes } from "@backend/routes";
import type { Customer } from "@backend/models/Customer";
import type { CustomerGroup } from "@backend/models/CustomerGroup";
import type { Utang, UtangMode } from "@backend/models/Utang";
import type { CustomerGroupMember } from "@backend/models/CustomerGroupMember";

/**
 * Customers & Utang management screen.
 *
 * Three tabs:
 *   Customers  - CRUD customer information
 *   Groups     - CRUD customer groups + manage members
 *   Utang      - record debts with 4 behaviours:
 *                  1. INDIVIDUAL - one customer owes the whole amount
 *                  2. SHARED     - two customers split (e.g. 50/50)
 *                  3. COMMON     - group shares, one designated payer
 *                  4. Partial payments - pay any amount, balance auto-calculated
 *
 * UI follows the same MySariStore design language as products.tsx.
 */

type Tab = "customers" | "groups" | "utang";

const BRAND_PURPLE = StoreColors.primary;
const BRAND_DARK = StoreColors.header;
const BRAND_LAVENDER = StoreColors.pale;
const SURFACE = StoreColors.background;
const INK = StoreColors.ink;
const MUTED = StoreColors.muted;
const GREEN = StoreColors.primary;
const GREEN_BG = StoreColors.greenSoft;
const AMBER = StoreColors.amber;
const AMBER_BG = StoreColors.amberSoft;
const RED = StoreColors.red;
const RED_BG = StoreColors.redSoft;
const SHEET_RADIUS = 28;

export default function CustomersScreen() {
  const [tab, setTab] = useState<Tab>("customers");
  const [search, setSearch] = useState("");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [utangs, setUtangs] = useState<Utang[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerForm, setCustomerForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [groupForm, setGroupForm] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CustomerGroup | null>(null);
  const [utangForm, setUtangForm] = useState(false);
  const [payUtang, setPayUtang] = useState<Utang | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [c, g, u] = await Promise.all([
        routes.customers.list(),
        routes.customerGroups.list(),
        routes.utangs.list(),
      ]);
      if (c.ok) setCustomers(c.data);
      else setError(c.error);
      if (g.ok) setGroups(g.data);
      if (u.ok) setUtangs(u.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filteredCustomers = customers.filter((c) =>
    `${c.first_name} ${c.last_name} ${c.customer_code}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  const reload = () => {
    setRefreshing(true);
    load();
  };

  return (
    <View style={styles.container}>
      <StoreHeader
        title="Customers & credit"
        subtitle="Know your neighbors, keep credit clear."
        count={customers.length}
        eyebrow="MyTindahan · CUSTOMER BOOK"
      />

      <View style={styles.body}>
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <ThemedText style={styles.searchIcon}>⌕</ThemedText>
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search customers"
              placeholderTextColor={MUTED}
              returnKeyType="search"
            />
          </View>
        </View>

        <View style={styles.pillRow}>
          <PillButton
            label="Customers"
            active={tab === "customers"}
            onPress={() => setTab("customers")}
          />
          <PillButton
            label="Groups"
            active={tab === "groups"}
            onPress={() => setTab("groups")}
          />
          <PillButton
            label="Utang"
            active={tab === "utang"}
            onPress={() => setTab("utang")}
          />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={BRAND_PURPLE} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
            <Pressable onPress={load} style={styles.retryButton}>
              <ThemedText type="linkPrimary">Retry</ThemedText>
            </Pressable>
          </View>
        ) : tab === "customers" ? (
          <FlatList
            data={filteredCustomers}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.listContent}
            refreshing={refreshing}
            onRefresh={reload}
            ItemSeparatorComponent={() => <View style={styles.divider} />}
            ListEmptyComponent={
              <View style={styles.center}>
                <ThemedText type="small" style={{ color: MUTED }}>
                  No customers yet. Tap + to add one.
                </ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <CustomerRow
                customer={item}
                onEdit={() => {
                  setEditingCustomer(item);
                  setCustomerForm(true);
                }}
                onDelete={() => confirmDeleteCustomer(item)}
              />
            )}
            ListFooterComponent={<View style={{ height: BottomTabInset + 90 }} />}
          />
        ) : tab === "groups" ? (
          <GroupsTab
            groups={groups}
            customers={customers}
            refreshing={refreshing}
            onRefresh={reload}
            onAdd={() => {
              setEditingGroup(null);
              setGroupForm(true);
            }}
            onEdit={(g) => {
              setEditingGroup(g);
              setGroupForm(true);
            }}
            onDelete={confirmDeleteGroup}
          />
        ) : (
          <UtangTab
            utangs={utangs}
            customers={customers}
            groups={groups}
            refreshing={refreshing}
            onRefresh={reload}
            onAdd={() => setUtangForm(true)}
            onPay={(u) => setPayUtang(u)}
          />
        )}

        {/* Floating add button (hidden on utang tab, which has its own) */}
        {tab !== "utang" ? (
          <Pressable
            onPress={() => {
              if (tab === "customers") {
                setEditingCustomer(null);
                setCustomerForm(true);
              } else {
                setEditingGroup(null);
                setGroupForm(true);
              }
            }}
            accessibilityLabel="Add"
            style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
          >
            <ThemedText style={styles.fabText}>+</ThemedText>
          </Pressable>
        ) : null}
      </View>

      <CustomerFormModal
        visible={customerForm}
        customer={editingCustomer}
        onClose={() => setCustomerForm(false)}
        onSaved={() => {
          setCustomerForm(false);
          load();
        }}
        onDelete={(c) => {
          setCustomerForm(false);
          confirmDeleteCustomer(c);
        }}
      />

      <GroupFormModal
        visible={groupForm}
        group={editingGroup}
        onClose={() => setGroupForm(false)}
        onSaved={() => {
          setGroupForm(false);
          load();
        }}
      />

      <UtangFormModal
        visible={utangForm}
        customers={customers}
        groups={groups}
        onClose={() => setUtangForm(false)}
        onSaved={() => {
          setUtangForm(false);
          load();
        }}
      />

      <PaymentModal
        visible={payUtang != null}
        utang={payUtang}
        onClose={() => setPayUtang(null)}
        onPaid={() => {
          setPayUtang(null);
          load();
        }}
      />
    </View>
  );

  function confirmDeleteCustomer(customer: Customer) {
    Alert.alert(
      "Delete customer",
      `Delete "${customer.first_name} ${customer.last_name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const res = await routes.customers.remove(customer.id);
            if (!res.ok) Alert.alert("Error", res.error);
            else load();
          },
        },
      ],
    );
  }

  function confirmDeleteGroup(group: CustomerGroup) {
    Alert.alert(
      "Delete group",
      `Delete "${group.group_name}" and all its members?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const res = await routes.customerGroups.remove(group.id);
            if (!res.ok) Alert.alert("Error", res.error);
            else load();
          },
        },
      ],
    );
  }
}

function PillButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.pill, active && styles.pillActive]}
    >
      <ThemedText
        type="smallBold"
        style={{ color: active ? "#FFFFFF" : MUTED }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

function CustomerRow({
  customer,
  onEdit,
  onDelete,
}: {
  customer: Customer;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <Pressable
      onPress={onEdit}
      onLongPress={onDelete}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.productAvatar}>
        <ThemedText type="subtitle" style={styles.productAvatarText}>
          {customer.first_name.charAt(0).toUpperCase()}
        </ThemedText>
      </View>
      <View style={styles.rowMiddle}>
        <ThemedText type="smallBold" style={styles.productName} numberOfLines={1}>
          {customer.first_name} {customer.last_name}
        </ThemedText>
        <ThemedText type="small" style={{ color: MUTED }}>
          {customer.customer_code}
          {customer.contact_number ? `  ·  ${customer.contact_number}` : ""}
        </ThemedText>
      </View>
      <View style={styles.rowRight}>
        <ThemedText type="small" style={{ color: MUTED }}>
          ₱{customer.credit_limit.toFixed(0)} limit
        </ThemedText>
        <ThemedText style={styles.chevron}>›</ThemedText>
      </View>
    </Pressable>
  );
}

function GroupsTab({
  groups,
  customers,
  refreshing,
  onRefresh,
  onAdd,
  onEdit,
  onDelete,
}: {
  groups: CustomerGroup[];
  customers: Customer[];
  refreshing: boolean;
  onRefresh: () => void;
  onAdd: () => void;
  onEdit: (g: CustomerGroup) => void;
  onDelete: (g: CustomerGroup) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [members, setMembers] = useState<Record<number, CustomerGroupMember[]>>(
    {},
  );
  const [addMemberFor, setAddMemberFor] = useState<number | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      // nothing extra; members loaded on expand
    }, []),
  );

  async function toggle(group: CustomerGroup) {
    if (expanded === group.id) {
      setExpanded(null);
      return;
    }
    setExpanded(group.id);
    if (!members[group.id]) {
      const res = await routes.customerGroupMembers.listByGroup(group.id);
      if (res.ok) {
        setMembers((prev) => ({ ...prev, [group.id]: res.data }));
      }
    }
  }

  async function handleAddMember() {
    if (addMemberFor == null || selectedCustomer == null) return;
    const res = await routes.customerGroupMembers.create({
      group_id: addMemberFor,
      customer_id: selectedCustomer,
    });
    if (!res.ok) {
      Alert.alert("Error", res.error);
      return;
    }
    const refreshed = await routes.customerGroupMembers.listByGroup(addMemberFor);
    if (refreshed.ok) {
      setMembers((prev) => ({ ...prev, [addMemberFor]: refreshed.data }));
    }
    setAddMemberFor(null);
    setSelectedCustomer(null);
  }

  async function handleRemoveMember(groupId: number, customerId: number) {
    const res = await routes.customerGroupMembers.removeByGroupAndCustomer(
      groupId,
      customerId,
    );
    if (!res.ok) {
      Alert.alert("Error", res.error);
      return;
    }
    const refreshed = await routes.customerGroupMembers.listByGroup(groupId);
    if (refreshed.ok) {
      setMembers((prev) => ({ ...prev, [groupId]: refreshed.data }));
    }
  }

  if (groups.length === 0) {
    return (
      <View style={styles.center}>
        <ThemedText type="small" style={{ color: MUTED }}>
          No groups yet. Tap + to create one.
        </ThemedText>
      </View>
    );
  }

  const availableCustomers = customers.filter(
    (c) =>
      addMemberFor == null ||
      !(members[addMemberFor] ?? []).some((m) => m.customer_id === c.id),
  );

  return (
    <FlatList
      data={groups}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.listContent}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ItemSeparatorComponent={() => <View style={styles.divider} />}
      renderItem={({ item }) => (
        <View>
          <Pressable
            onPress={() => toggle(item)}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          >
            <View style={styles.productAvatar}>
              <ThemedText type="subtitle" style={styles.productAvatarText}>
                {item.group_name.charAt(0).toUpperCase()}
              </ThemedText>
            </View>
            <View style={styles.rowMiddle}>
              <ThemedText type="smallBold" style={styles.productName}>
                {item.group_name}
              </ThemedText>
              <ThemedText type="small" style={{ color: MUTED }} numberOfLines={1}>
                {item.description ?? "No description"}
              </ThemedText>
            </View>
            <View style={styles.rowRight}>
              <ThemedText style={styles.chevron}>
                {expanded === item.id ? "⌄" : "›"}
              </ThemedText>
            </View>
          </Pressable>

          {expanded === item.id ? (
            <View style={styles.groupDetail}>
              {(members[item.id] ?? []).length === 0 ? (
                <ThemedText type="small" style={{ color: MUTED }}>
                  No members yet.
                </ThemedText>
              ) : (
                (members[item.id] ?? []).map((m) => {
                  const cust = customers.find((c) => c.id === m.customer_id);
                  return (
                    <View key={m.id} style={styles.memberRow}>
                      <ThemedText type="small" style={{ flex: 1 }}>
                        {cust
                          ? `${cust.first_name} ${cust.last_name}`
                          : `Customer #${m.customer_id}`}
                      </ThemedText>
                      <Pressable
                        onPress={() => handleRemoveMember(item.id, m.customer_id)}
                        hitSlop={6}
                      >
                        <ThemedText type="smallBold" style={{ color: RED }}>
                          Remove
                        </ThemedText>
                      </Pressable>
                    </View>
                  );
                })
              )}

              {addMemberFor === item.id ? (
                <View style={styles.addMemberBox}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.memberChips}>
                    {availableCustomers.map((c) => (
                      <Pressable
                        key={c.id}
                        onPress={() => setSelectedCustomer(c.id)}
                        style={[
                          styles.chip,
                          selectedCustomer === c.id && styles.chipActive,
                        ]}>
                        <ThemedText
                          type="small"
                          style={{
                            color: selectedCustomer === c.id ? "#FFFFFF" : MUTED,
                          }}>
                          {c.first_name}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <View style={styles.addMemberActions}>
                    <Pressable
                      onPress={() => {
                        setAddMemberFor(null);
                        setSelectedCustomer(null);
                      }}
                      style={[styles.imageActionButton, { flex: 1 }]}>
                      <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                        Cancel
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={handleAddMember}
                      disabled={selectedCustomer == null}
                      style={[
                        styles.imageActionButton,
                        { flex: 1, backgroundColor: BRAND_PURPLE },
                      ]}>
                      <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                        Add
                      </ThemedText>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => {
                    setAddMemberFor(item.id);
                    setSelectedCustomer(null);
                  }}
                  style={styles.addMemberButton}>
                  <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                    + Add member
                  </ThemedText>
                </Pressable>
              )}

              <Pressable
                onPress={() => onEdit(item)}
                style={styles.addMemberButton}>
                <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                  Edit group
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => onDelete(item)}
                style={styles.addMemberButton}>
                <ThemedText type="smallBold" style={{ color: RED }}>
                  Delete group
                </ThemedText>
              </Pressable>
            </View>
          ) : null}
        </View>
      )}
      ListFooterComponent={<View style={{ height: BottomTabInset + 90 }} />}
    />
  );
}

function UtangTab({
  utangs,
  customers,
  groups,
  refreshing,
  onRefresh,
  onAdd,
  onPay,
}: {
  utangs: Utang[];
  customers: Customer[];
  groups: CustomerGroup[];
  refreshing: boolean;
  onRefresh: () => void;
  onAdd: () => void;
  onPay: (u: Utang) => void;
}) {
  if (utangs.length === 0) {
    return (
      <View style={styles.center}>
        <ThemedText type="small" style={{ color: MUTED }}>
          No utang recorded yet.
        </ThemedText>
        <Pressable onPress={onAdd} style={styles.retryButton}>
          <ThemedText type="linkPrimary">Record your first utang</ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      data={utangs}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.listContent}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ItemSeparatorComponent={() => <View style={styles.divider} />}
      renderItem={({ item }) => {
        const statusColor =
          item.status === "PAID"
            ? GREEN
            : item.status === "PARTIAL"
              ? AMBER
              : RED;
        const statusBg =
          item.status === "PAID"
            ? GREEN_BG
            : item.status === "PARTIAL"
              ? AMBER_BG
              : RED_BG;
        const payer = customers.find((c) => c.id === item.payer_id);
        return (
          <View style={styles.row}>
            <View style={styles.rowMiddle}>
              <ThemedText type="smallBold" style={styles.productName}>
                {item.reference_number}
              </ThemedText>
              <ThemedText type="small" style={{ color: MUTED }}>
                {item.utang_mode}
                {payer ? ` · Payer: ${payer.first_name}` : ""}
              </ThemedText>
              <ThemedText type="small" style={{ color: MUTED }}>
                Balance: ₱{item.remaining_balance.toFixed(2)} / ₱
                {item.total_amount.toFixed(2)}
              </ThemedText>
            </View>
            <View style={styles.rowRight}>
              <View style={[styles.stockPill, { backgroundColor: statusBg }]}>
                <ThemedText type="smallBold" style={{ color: statusColor }}>
                  {item.status}
                </ThemedText>
              </View>
              {item.status !== "PAID" ? (
                <Pressable
                  onPress={() => onPay(item)}
                  hitSlop={6}
                  style={({ pressed }) => [
                    styles.stockPill,
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                    Pay
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      }}
      ListFooterComponent={<View style={{ height: BottomTabInset + 90 }} />}
    />
  );
}

function ModalHeader({ title }: { title: string }) {
  return (
    <SafeAreaView edges={["top"]} style={styles.headerSafe}>
      <View style={styles.header}>
        <ThemedText
          type="subtitle"
          style={[styles.headerTitle, { flex: 1 }]}
          numberOfLines={1}>
          {title}
        </ThemedText>
      </View>
    </SafeAreaView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" style={styles.fieldLabel}>
        {label}
      </ThemedText>
      {children}
    </View>
  );
}

function inputStyle(theme: ReturnType<typeof useTheme>) {
  void theme;
  return [styles.input, { color: INK }];
}

function CustomerFormModal({
  visible,
  customer,
  onClose,
  onSaved,
  onDelete,
}: {
  visible: boolean;
  customer: Customer | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (c: Customer) => void;
}) {
  const theme = useTheme();
  const [code, setCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [contact, setContact] = useState("");
  const [address, setAddress] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initializedFor, setInitializedFor] = useState<number | null>(null);

  const targetId = customer?.id ?? -1;
  if (visible && initializedFor !== targetId) {
    setInitializedFor(targetId);
    setCode(customer?.customer_code ?? "");
    setFirstName(customer?.first_name ?? "");
    setLastName(customer?.last_name ?? "");
    setContact(customer?.contact_number ?? "");
    setAddress(customer?.address ?? "");
    setCreditLimit(customer ? String(customer.credit_limit) : "");
    setError(null);
  }

  async function handleSave() {
    setError(null);
    if (!code.trim()) return setError("Customer code is required");
    if (!firstName.trim()) return setError("First name is required");
    if (!lastName.trim()) return setError("Last name is required");
    setSaving(true);
    try {
      const payload = {
        customer_code: code.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        contact_number: contact.trim() || null,
        address: address.trim() || null,
        credit_limit: parseFloat(creditLimit) || 0,
      };
      const res = customer
        ? await routes.customers.update(customer.id, payload)
        : await routes.customers.create(payload);
      if (!res.ok) {
        setError(res.error);
        setSaving(false);
        return;
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <ModalHeader title={customer ? "Edit Customer" : "Add Customer"} />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.formContent}>
            <Field label="Customer code">
              <TextInput
                style={inputStyle(theme)}
                value={code}
                onChangeText={setCode}
                placeholder="e.g. C001"
                placeholderTextColor={MUTED}
              />
            </Field>
            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <Field label="First name">
                  <TextInput
                    style={inputStyle(theme)}
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="Juan"
                    placeholderTextColor={MUTED}
                  />
                </Field>
              </View>
              <View style={styles.flex}>
                <Field label="Last name">
                  <TextInput
                    style={inputStyle(theme)}
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Dela Cruz"
                    placeholderTextColor={MUTED}
                  />
                </Field>
              </View>
            </View>
            <Field label="Contact number">
              <TextInput
                style={inputStyle(theme)}
                value={contact}
                onChangeText={setContact}
                placeholder="0917..."
                placeholderTextColor={MUTED}
                keyboardType="phone-pad"
              />
            </Field>
            <Field label="Address">
              <TextInput
                style={inputStyle(theme)}
                value={address}
                onChangeText={setAddress}
                placeholder="Optional"
                placeholderTextColor={MUTED}
              />
            </Field>
            <Field label="Credit limit">
              <TextInput
                style={inputStyle(theme)}
                value={creditLimit}
                onChangeText={setCreditLimit}
                placeholder="0.00"
                placeholderTextColor={MUTED}
                keyboardType="decimal-pad"
              />
            </Field>

            {error ? (
              <ThemedText type="small" style={styles.errorText}>
                {error}
              </ThemedText>
            ) : null}

            {customer ? (
              <Pressable
                onPress={() => onDelete(customer)}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="smallBold" style={{ color: RED }}>
                  Delete Customer
                </ThemedText>
              </Pressable>
            ) : null}
          </ScrollView>

          <View style={styles.modalFooter}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerButtonOutline,
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={({ pressed }) => [
                styles.footerButton,
                { backgroundColor: BRAND_PURPLE },
                pressed && styles.pressed,
              ]}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Save
                </ThemedText>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function GroupFormModal({
  visible,
  group,
  onClose,
  onSaved,
}: {
  visible: boolean;
  group: CustomerGroup | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initializedFor, setInitializedFor] = useState<number | null>(null);

  const targetId = group?.id ?? -1;
  if (visible && initializedFor !== targetId) {
    setInitializedFor(targetId);
    setName(group?.group_name ?? "");
    setDescription(group?.description ?? "");
    setError(null);
  }

  async function handleSave() {
    setError(null);
    if (!name.trim()) return setError("Group name is required");
    setSaving(true);
    try {
      const payload = {
        group_name: name.trim(),
        description: description.trim() || null,
      };
      const res = group
        ? await routes.customerGroups.update(group.id, payload)
        : await routes.customerGroups.create(payload);
      if (!res.ok) {
        setError(res.error);
        setSaving(false);
        return;
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <ModalHeader title={group ? "Edit Group" : "Add Group"} />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.formContent}>
            <Field label="Group name">
              <TextInput
                style={inputStyle(theme)}
                value={name}
                onChangeText={setName}
                placeholder="e.g. Family ng Masa"
                placeholderTextColor={MUTED}
              />
            </Field>
            <Field label="Description">
              <TextInput
                style={inputStyle(theme)}
                value={description}
                onChangeText={setDescription}
                placeholder="Optional"
                placeholderTextColor={MUTED}
              />
            </Field>
            {error ? (
              <ThemedText type="small" style={styles.errorText}>
                {error}
              </ThemedText>
            ) : null}
          </ScrollView>

          <View style={styles.modalFooter}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerButtonOutline,
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={({ pressed }) => [
                styles.footerButton,
                { backgroundColor: BRAND_PURPLE },
                pressed && styles.pressed,
              ]}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Save
                </ThemedText>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function UtangFormModal({
  visible,
  customers,
  groups,
  onClose,
  onSaved,
}: {
  visible: boolean;
  customers: Customer[];
  groups: CustomerGroup[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const theme = useTheme();
  const [mode, setMode] = useState<UtangMode>("INDIVIDUAL");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [customer2Id, setCustomer2Id] = useState<number | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [payerId, setPayerId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // group members for COMMON mode payer selection
  const [groupMembers, setGroupMembers] = useState<Customer[]>([]);

  async function loadGroupMembers(gid: number | null) {
    if (gid == null) {
      setGroupMembers([]);
      return;
    }
    const res = await routes.customerGroups.getWithCustomers(gid);
    if (res.ok) setGroupMembers(res.data.customers);
  }

  function resetForOpen() {
    setMode("INDIVIDUAL");
    setReference(`UT-${Date.now().toString().slice(-6)}`);
    setDescription("");
    setTotal("");
    setCustomerId(null);
    setCustomer2Id(null);
    setGroupId(null);
    setPayerId(null);
    setGroupMembers([]);
    setError(null);
  }

  const [wasVisible, setWasVisible] = useState(false);
  if (visible && !wasVisible) {
    setWasVisible(true);
    resetForOpen();
  } else if (!visible && wasVisible) {
    setWasVisible(false);
  }

  async function handleSave() {
    setError(null);
    const amount = parseFloat(total);
    if (!reference.trim()) return setError("Reference number is required");
    if (isNaN(amount) || amount < 0) return setError("Enter a valid total amount");

    let participants: {
      customer_id: number;
      share_amount: number;
      is_payer?: boolean;
    }[] = [];

    if (mode === "INDIVIDUAL") {
      if (customerId == null) return setError("Select a customer");
      participants = [{ customer_id: customerId, share_amount: amount, is_payer: true }];
    } else if (mode === "SHARED") {
      if (customerId == null || customer2Id == null)
        return setError("Select two customers");
      if (customerId === customer2Id)
        return setError("Choose two different customers");
      const half = amount / 2;
      participants = [
        { customer_id: customerId, share_amount: half, is_payer: true },
        { customer_id: customer2Id, share_amount: half },
      ];
    } else {
      // COMMON
      if (groupId == null) return setError("Select a group");
      if (payerId == null) return setError("Select the designated payer");
      const res = await routes.customerGroups.getWithCustomers(groupId);
      if (!res.ok) return setError(res.error);
      const members = res.data.customers;
      if (members.length === 0) return setError("Group has no members");
      const share = amount / members.length;
      participants = members.map((m) => ({
        customer_id: m.id,
        share_amount: share,
        is_payer: m.id === payerId,
      }));
    }

    setSaving(true);
    try {
      const res = await routes.utangs.create({
        utang: {
          reference_number: reference.trim(),
          utang_mode: mode,
          customer_id: mode === "INDIVIDUAL" ? customerId : null,
          group_id: mode === "COMMON" ? groupId : null,
          payer_id:
            mode === "INDIVIDUAL"
              ? customerId
              : mode === "SHARED"
                ? customerId
                : payerId,
          description: description.trim() || null,
          total_amount: amount,
        },
        participants,
      });
      if (!res.ok) {
        setError(res.error);
        setSaving(false);
        return;
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <ModalHeader title="Record Utang" />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.formContent}>
            <Field label="Utang type">
              <View style={styles.typeRow}>
                {(["INDIVIDUAL", "SHARED", "COMMON"] as UtangMode[]).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setMode(t)}
                    style={[
                      styles.typeButton,
                      mode === t && { backgroundColor: BRAND_PURPLE },
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={{ color: mode === t ? "#FFFFFF" : BRAND_PURPLE }}>
                      {t}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            </Field>

            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <Field label="Reference #">
                  <TextInput
                    style={inputStyle(theme)}
                    value={reference}
                    onChangeText={setReference}
                    placeholder="UT-0001"
                    placeholderTextColor={MUTED}
                  />
                </Field>
              </View>
              <View style={styles.flex}>
                <Field label="Total amount">
                  <TextInput
                    style={inputStyle(theme)}
                    value={total}
                    onChangeText={setTotal}
                    placeholder="0.00"
                    placeholderTextColor={MUTED}
                    keyboardType="decimal-pad"
                  />
                </Field>
              </View>
            </View>

            {mode === "INDIVIDUAL" ? (
              <Field label="Customer">
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.chipsRow}>
                    {customers.map((c) => (
                      <Pressable
                        key={c.id}
                        onPress={() => setCustomerId(c.id)}
                        style={[
                          styles.chip,
                          customerId === c.id && styles.chipActive,
                        ]}>
                        <ThemedText
                          type="small"
                          style={{
                            color: customerId === c.id ? "#FFFFFF" : MUTED,
                          }}>
                          {c.first_name} {c.last_name}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              </Field>
            ) : mode === "SHARED" ? (
              <>
                <Field label="Customer 1">
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.chipsRow}>
                      {customers.map((c) => (
                        <Pressable
                          key={c.id}
                          onPress={() => setCustomerId(c.id)}
                          style={[
                            styles.chip,
                            customerId === c.id && styles.chipActive,
                          ]}>
                          <ThemedText
                            type="small"
                            style={{
                              color: customerId === c.id ? "#FFFFFF" : MUTED,
                            }}>
                            {c.first_name}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </Field>
                <Field label="Customer 2">
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.chipsRow}>
                      {customers.map((c) => (
                        <Pressable
                          key={c.id}
                          onPress={() => setCustomer2Id(c.id)}
                          style={[
                            styles.chip,
                            customer2Id === c.id && styles.chipActive,
                          ]}>
                          <ThemedText
                            type="small"
                            style={{
                              color: customer2Id === c.id ? "#FFFFFF" : MUTED,
                            }}>
                            {c.first_name}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </Field>
              </>
            ) : (
              <>
                <Field label="Group">
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.chipsRow}>
                      {groups.map((g) => (
                        <Pressable
                          key={g.id}
                          onPress={() => {
                            setGroupId(g.id);
                            setPayerId(null);
                            loadGroupMembers(g.id);
                          }}
                          style={[
                            styles.chip,
                            groupId === g.id && styles.chipActive,
                          ]}>
                          <ThemedText
                            type="small"
                            style={{
                              color: groupId === g.id ? "#FFFFFF" : MUTED,
                            }}>
                            {g.group_name}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </Field>
                <Field label="Designated payer">
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.chipsRow}>
                      {groupMembers.map((m) => (
                        <Pressable
                          key={m.id}
                          onPress={() => setPayerId(m.id)}
                          style={[
                            styles.chip,
                            payerId === m.id && styles.chipActive,
                          ]}>
                          <ThemedText
                            type="small"
                            style={{
                              color: payerId === m.id ? "#FFFFFF" : MUTED,
                            }}>
                            {m.first_name}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </Field>
              </>
            )}

            <Field label="Description">
              <TextInput
                style={inputStyle(theme)}
                value={description}
                onChangeText={setDescription}
                placeholder="Optional"
                placeholderTextColor={MUTED}
              />
            </Field>

            {error ? (
              <ThemedText type="small" style={styles.errorText}>
                {error}
              </ThemedText>
            ) : null}
          </ScrollView>

          <View style={styles.modalFooter}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerButtonOutline,
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={({ pressed }) => [
                styles.footerButton,
                { backgroundColor: BRAND_PURPLE },
                pressed && styles.pressed,
              ]}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Save
                </ThemedText>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function PaymentModal({
  visible,
  utang,
  onClose,
  onPaid,
}: {
  visible: boolean;
  utang: Utang | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  const theme = useTheme();
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [wasVisible, setWasVisible] = useState(false);
  if (visible && !wasVisible) {
    setWasVisible(true);
    setAmount("");
    setRemarks("");
    setError(null);
  } else if (!visible && wasVisible) {
    setWasVisible(false);
  }

  async function handlePay() {
    setError(null);
    if (!utang) return;
    const value = parseFloat(amount);
    if (isNaN(value) || value <= 0) return setError("Enter a valid amount");
    setSaving(true);
    try {
      const res = await routes.utangs.pay({
        utang_id: utang.id,
        amount: value,
        remarks: remarks.trim() || null,
      });
      if (!res.ok) {
        setError(res.error);
        setSaving(false);
        return;
      }
      onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <ModalHeader title={`Payment: ${utang?.reference_number ?? ""}`} />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.formContent}>
            <View style={styles.balanceCard}>
              <ThemedText type="small" style={{ color: MUTED }}>
                Remaining balance
              </ThemedText>
              <ThemedText style={styles.balanceValue}>
                ₱{(utang?.remaining_balance ?? 0).toFixed(2)}
              </ThemedText>
            </View>
            <Field label="Amount to pay">
              <TextInput
                style={inputStyle(theme)}
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor={MUTED}
                keyboardType="decimal-pad"
              />
            </Field>
            <Field label="Remarks (optional)">
              <TextInput
                style={inputStyle(theme)}
                value={remarks}
                onChangeText={setRemarks}
                placeholder="e.g. Partial payment"
                placeholderTextColor={MUTED}
              />
            </Field>
            {error ? (
              <ThemedText type="small" style={styles.errorText}>
                {error}
              </ThemedText>
            ) : null}
          </ScrollView>

          <View style={styles.modalFooter}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerButtonOutline,
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handlePay}
              disabled={saving}
              style={({ pressed }) => [
                styles.footerButton,
                { backgroundColor: BRAND_PURPLE },
                pressed && styles.pressed,
              ]}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Pay
                </ThemedText>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: SURFACE },
  flex: { flex: 1 },
  sheet: {
    marginTop: -22,
    backgroundColor: SURFACE,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    overflow: "hidden",
  },
  body: {
    flex: 1,
    marginTop: -22,
    backgroundColor: SURFACE,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    overflow: "hidden",
    maxWidth: MaxContentWidth,
    width: "100%",
    alignSelf: "center",
  },

  headerSafe: { backgroundColor: BRAND_DARK },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 36,
    backgroundColor: BRAND_DARK,
  },
  headerSide: { width: 44 },
  headerTitle: { color: INK, fontSize: 20, fontWeight: "700", textAlign: "center" },
  countBadge: {
    minWidth: 28,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  countBadgeText: { color: BRAND_PURPLE, fontSize: 12 },

  searchWrap: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: StoreColors.line,
    paddingHorizontal: 14,
  },
  searchIcon: { fontSize: 25, lineHeight: 28, marginRight: 8, color: GREEN },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    color: INK,
    fontSize: 14,
  },
  pillRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  pill: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#F0EEE6",
  },
  pillActive: { backgroundColor: BRAND_PURPLE },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
  errorText: { color: RED, textAlign: "center" },
  retryButton: { paddingVertical: 4 },

  listContent: { paddingHorizontal: 12 },
  divider: { height: 10, backgroundColor: "transparent" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginHorizontal: 2,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: "#FFFFFF",
  },
  rowPressed: { opacity: 0.82 },
  rowMiddle: { flex: 1, gap: 3 },
  rowRight: { alignItems: "flex-end", gap: 6 },
  productAvatar: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: BRAND_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  productAvatarText: { color: BRAND_PURPLE, fontWeight: "800" },
  productName: { color: INK, fontSize: 16 },
  chevron: { color: MUTED, fontSize: 24, lineHeight: 24 },
  stockPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: BRAND_LAVENDER,
  },

  fab: {
    position: "absolute",
    right: 20,
    bottom: BottomTabInset + 16,
    width: 58,
    height: 58,
    borderRadius: 22,
    backgroundColor: BRAND_PURPLE,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: BRAND_PURPLE,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  fabText: { color: "#FFFFFF", fontSize: 32, lineHeight: 36, fontWeight: "400" },

  pressed: { opacity: 0.6 },

  // Group detail
  groupDetail: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: StoreColors.line,
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginBottom: 8,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
  },
  addMemberBox: { gap: 8 },
  memberChips: { flexGrow: 0 },
  addMemberActions: { flexDirection: "row", gap: 8 },
  addMemberButton: { paddingVertical: 6 },
  chipsRow: { flexDirection: "row", gap: 8, paddingRight: 8 },

  // Chips
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "#F0EEE6",
    borderWidth: 1,
    borderColor: StoreColors.line,
  },
  chipActive: { backgroundColor: BRAND_PURPLE, borderColor: BRAND_PURPLE },

  // Modals
  formContent: { padding: 20, gap: 12 },
  twoCol: { flexDirection: "row", gap: 12 },
  field: { gap: 6 },
  fieldLabel: { color: INK, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
  },
  typeRow: { flexDirection: "row", gap: 10 },
  typeButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D7E8DE",
    backgroundColor: BRAND_LAVENDER,
    alignItems: "center",
  },
  balanceCard: {
    alignItems: "center",
    gap: 4,
    paddingVertical: 18,
    borderRadius: 18,
    backgroundColor: BRAND_LAVENDER,
  },
  balanceValue: {
    color: BRAND_PURPLE,
    fontSize: 40,
    lineHeight: 46,
    fontWeight: "800",
  },
  deleteButton: {
    marginTop: 8,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F3C7C1",
    backgroundColor: RED_BG,
    alignItems: "center",
  },
  modalFooter: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  footerButton: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  footerButtonOutline: {
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: "#C9DFD3",
  },
  imageActionButton: {
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D7E8DE",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
});