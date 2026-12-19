import {
  useCallback,
  useEffect,
  useState,
  type ReactElement,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import * as Linking from "expo-linking";
import {
  LocalizedImage as Image,
  LocalizedPressable as Pressable,
} from "@/components/localized-controls";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
import { getDatabase } from "@backend/database";
import { DATABASE_VERSION, TABLES } from "@backend/config/db";
import {
  translateText,
  useAppAlert,
  useAppLanguage,
} from "@/components/app-language-provider";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import {
  StoreSkeleton,
  StoreSkeletonOverlay,
} from "@/components/store-skeleton";
import {
  BottomTabInset,
  createAdaptiveStyles,
  MaxContentWidth,
  subscribeToTheme,
  StoreColors,
} from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { StoreHeader } from "@/components/store-header";
import { resolveProductImageSource } from "@/constants/product-images";
import { routes } from "@backend/routes";
import { requireOptionalNativeModule } from "expo-modules-core";
import type { Customer, CustomerGender } from "@backend/models/Customer";
import type { CustomerGroup } from "@backend/models/CustomerGroup";
import type { CustomerGroupMember } from "@backend/models/CustomerGroupMember";
import type {
  DebtAccountSummary,
  DebtCustomerLedger,
  DebtPaymentStrategy,
} from "@backend/models/DebtLedger";
import type { Sale } from "@backend/models/Sale";
import { getStorePluginEnabled } from "@/constants/store-plugins";

/**
 * Customers & Utang management screen.
 *
 * Customer mode manages customer and group records. Utang mode manages
 * itemized credit, responsible debtors, and allocated payments.
 *
 * UI follows the same MySariStore design language as products.tsx.
 */

type Tab = "customers" | "groups" | "utang";
type CustomerManagementMode = "customers" | "utang";
type DebtAccountFilter = "ALL" | "OWES" | "PAID" | "OVERDUE" | "DUE_SOON";
type DebtAccountSort = "BALANCE" | "OLDEST" | "RECENT";
type ReportRange = "ALL" | "DAY" | "CUSTOM";

interface PaymentAllocationPreview {
  itemId: number;
  productName: string;
  referenceNumber: string;
  obligationDate: string;
  appliedCentavos: number;
  remainingCentavos: number;
}

interface PaymentReceiptData {
  paymentId: number;
  paymentDate: string;
  amountCentavos: number;
  externalReference: string | null;
  remarks: string | null;
  allocations: PaymentAllocationPreview[];
  remainingBalanceCentavos: number;
}

interface UtangReportRange {
  startDate: string | null;
  endDate: string | null;
  label: string;
}

let BRAND_PURPLE = StoreColors.primary;
let BRAND_DARK = StoreColors.header;
let BRAND_LAVENDER = StoreColors.pale;
let SURFACE = StoreColors.background;
let INK = StoreColors.ink;
let MUTED = StoreColors.muted;
let GREEN = StoreColors.primary;
let GREEN_BG = StoreColors.greenSoft;
let AMBER = StoreColors.amber;
let AMBER_BG = StoreColors.amberSoft;
let RED = StoreColors.red;
let RED_BG = StoreColors.redSoft;
const SHEET_RADIUS = 28;
const CUSTOMER_PROFILE_IMAGES: Record<CustomerGender, number> = {
  male: require("@/assets/images/male_profile.webp"),
  female: require("@/assets/images/female_profile.webp"),
};
const CUSTOMER_GENDER_OPTIONS: {
  value: CustomerGender;
  label: string;
}[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

subscribeToTheme(() => {
  BRAND_PURPLE = StoreColors.primary;
  BRAND_DARK = StoreColors.header;
  BRAND_LAVENDER = StoreColors.pale;
  SURFACE = StoreColors.background;
  INK = StoreColors.ink;
  MUTED = StoreColors.muted;
  GREEN = StoreColors.primary;
  GREEN_BG = StoreColors.greenSoft;
  AMBER = StoreColors.amber;
  AMBER_BG = StoreColors.amberSoft;
  RED = StoreColors.red;
  RED_BG = StoreColors.redSoft;
});

export function CustomerManagementScreen({
  mode,
}: {
  mode: CustomerManagementMode;
}) {
  const showAlert = useAppAlert();
  const { language } = useAppLanguage();
  useColorScheme();
  const [tab, setTab] = useState<Tab>(
    mode === "utang" ? "utang" : "customers",
  );
  const [search, setSearch] = useState("");
  const [utangSearch, setUtangSearch] = useState("");
  const [backupInProgress, setBackupInProgress] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [debtAccounts, setDebtAccounts] = useState<DebtAccountSummary[]>([]);
  const [customerSales, setCustomerSales] = useState<Sale[]>([]);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(false);
  const [followUpEnabled, setFollowUpEnabled] = useState(false);
  const [pluginSettingError, setPluginSettingError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerForm, setCustomerForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [groupForm, setGroupForm] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CustomerGroup | null>(null);
  const [utangForm, setUtangForm] = useState(false);
  const [payCustomer, setPayCustomer] = useState<Customer | null>(null);
  const [detailsCustomer, setDetailsCustomer] = useState<Customer | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [c, g, d] = await Promise.all([
        routes.customers.list(),
        routes.customerGroups.list(),
        routes.debtLedger.listAccounts(),
      ]);
      if (c.ok) setCustomers(c.data);
      else setError(c.error);
      if (g.ok) setGroups(g.data);
      if (d.ok) setDebtAccounts(d.data);
      else setError(d.error);

      if (mode === "customers") {
        try {
          const enabled = await getStorePluginEnabled("customer-loyalty");
          setLoyaltyEnabled(enabled);
          setPluginSettingError(null);
          if (enabled) {
            const sales = await routes.sales.list();
            if (!sales.ok) throw new Error(sales.error);
            setCustomerSales(sales.data);
          } else {
            setCustomerSales([]);
          }
        } catch (caught) {
          setLoyaltyEnabled(false);
          setCustomerSales([]);
          setPluginSettingError(caught instanceof Error ? caught.message : String(caught));
        }
      } else {
        try {
          setFollowUpEnabled(await getStorePluginEnabled("utang-follow-up"));
          setPluginSettingError(null);
        } catch (caught) {
          setFollowUpEnabled(false);
          setPluginSettingError(caught instanceof Error ? caught.message : String(caught));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mode]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filteredCustomers = customers.filter((c) =>
    `${c.first_name} ${c.last_name} ${c.customer_code} ${c.contact_number ?? ""}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  async function exportStoreBackup() {
    setBackupInProgress(true);
    setBackupError(null);
    try {
      const db = await getDatabase();
      const tables: Record<string, unknown[]> = {};
      await db.withTransactionAsync(async () => {
        for (const tableName of Object.values(TABLES)) {
          tables[tableName] =
            tableName === TABLES.users
              ? await db.getAllAsync(
                  `SELECT id, name, role, created_at, updated_at FROM "${tableName}"`,
                )
              : await db.getAllAsync(`SELECT * FROM "${tableName}"`);
        }
      });
      const backup = JSON.stringify(
        {
          format: "mytindahan-business-data",
          formatVersion: 1,
          databaseVersion: DATABASE_VERSION,
          exportedAt: new Date().toISOString(),
          tables,
        },
        null,
        2,
      );
      const filename = `mytindahan-backup-${getTodayDateKey()}.json`;
      if (Platform.OS === "web") {
        const blob = new Blob([backup], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        // Keep FileSystem native evaluation out of web bundles.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { File, Paths } = require("expo-file-system") as typeof import("expo-file-system");
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Sharing = require("expo-sharing") as typeof import("expo-sharing");
        if (!(await Sharing.isAvailableAsync())) {
          throw new Error("File sharing is not available on this device.");
        }
        const file = new File(Paths.cache, filename);
        file.create({ overwrite: true });
        await file.write(backup);
        await Sharing.shareAsync(file.uri, {
          dialogTitle: "Back up store data",
          mimeType: "application/json",
          UTI: "public.json",
        });
      }
    } catch (caught) {
      setBackupError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBackupInProgress(false);
    }
  }

  const reload = () => {
    setRefreshing(true);
    load();
  };

  const customerHero: ReactElement | undefined =
    mode === "customers" && !loading && !error ? (
      <View style={styles.customerHero}>
        <View style={styles.customerHeroCopy}>
          <ThemedText type="smallBold" style={styles.customerHeroKicker}>
            YOUR NEIGHBORS
          </ThemedText>
          <ThemedText type="smallBold" style={styles.customerHeroTitle}>
            Your customer book
          </ThemedText>
          <ThemedText type="small" style={styles.customerHeroText}>
            Keep familiar faces and credit details together.
          </ThemedText>
          <View style={styles.customerHeroStats}>
            <View style={styles.customerHeroStat}>
              <ThemedText
                type="smallBold"
                style={styles.customerHeroStatValue}>
                {customers.length}
              </ThemedText>
              <ThemedText style={styles.customerHeroStatLabel}>
                customers
              </ThemedText>
            </View>
            <View style={styles.customerHeroStat}>
              <ThemedText
                type="smallBold"
                style={styles.customerHeroStatValue}>
                {groups.length}
              </ThemedText>
              <ThemedText style={styles.customerHeroStatLabel}>
                groups
              </ThemedText>
            </View>
          </View>
        </View>
        <Image
          source={require("@/assets/images/customer-hero.webp")}
          accessibilityLabel="Customer shopping at a neighborhood store"
          resizeMode="contain"
          style={styles.customerHeroImage}
        />
      </View>
    ) : undefined;
  const customerHeader: ReactElement | undefined =
    mode === "customers" ? (
      <>
        {customerHero}
        {loyaltyEnabled && tab === "customers" ? (
          <CustomerLoyaltyInsights
            customers={customers}
            sales={customerSales}
            error={pluginSettingError}
            onCall={(contact) => void contactCustomer(contact, "tel")}
            onMessage={(contact) => void contactCustomer(contact, "sms")}
          />
        ) : null}
        {!loyaltyEnabled && tab === "customers" && pluginSettingError ? (
          <ThemedText type="small" style={styles.errorText}>
            {translateText(
              "Customer loyalty insights could not be loaded:",
              language,
            )}{" "}
            {pluginSettingError}
          </ThemedText>
        ) : null}
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <ThemedText style={styles.searchIcon}>⌕</ThemedText>
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={tab === "groups" ? "Search groups" : "Search customers"}
              placeholderTextColor={MUTED}
              returnKeyType="search"
            />
          </View>
        </View>

        <View style={styles.pillRow}>
          <PillButton
            label="Customers"
            active={tab === "customers"}
            onPress={() => {
              setTab("customers");
              setSearch("");
            }}
          />
          <PillButton
            label="Groups"
            active={tab === "groups"}
            onPress={() => {
              setTab("groups");
              setSearch("");
            }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={exportStoreBackup}
          disabled={backupInProgress}
          style={({ pressed }) => [
            styles.backupButton,
            pressed && !backupInProgress && styles.pressed,
          ]}>
          {backupInProgress ? (
            <ActivityIndicator color={BRAND_PURPLE} />
          ) : (
            <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
              Export store backup (JSON)
            </ThemedText>
          )}
        </Pressable>
        <ThemedText type="small" style={styles.backupDescription}>
          Includes store records and financial history; excludes login credentials.
        </ThemedText>
        {backupError ? (
          <ThemedText type="small" style={styles.errorText}>
            Could not export backup: {backupError}
          </ThemedText>
        ) : null}
      </>
    ) : undefined;

  return (
    <View style={styles.container}>
      <StoreHeader
        title={mode === "utang" ? "Utang" : "Customers & credit"}
        subtitle={
          mode === "utang"
            ? "Customer balances and payments."
            : "Know your neighbors, keep credit clear."
        }
        count={mode === "customers" ? customers.length : undefined}
        compact
        eyebrow={
          mode === "utang"
            ? "MyTindahan · CREDIT LEDGER"
            : "MyTindahan · CUSTOMER BOOK"
        }
      />

      <View style={styles.body}>
        {loading ? (
          <View style={styles.flex}>
            {customerHeader}
            <StoreSkeleton variant="list" />
          </View>
        ) : error ? (
          <View style={styles.flex}>
            {customerHeader}
            <View style={styles.center}>
              <ThemedText type="small" style={styles.errorText}>
                {error}
              </ThemedText>
              <Pressable onPress={load} style={styles.retryButton}>
                <ThemedText type="linkPrimary">Retry</ThemedText>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.flex}>
            {mode === "utang" ? (
              <UtangTab
                debtAccounts={debtAccounts}
                customers={customers}
                search={utangSearch}
                onSearch={setUtangSearch}
                refreshing={refreshing}
                onRefresh={reload}
                onAdd={() => router.push("/product-utang")}
                onAddOpeningBalance={() => setUtangForm(true)}
                onPay={(customerId) => {
                  const customer = customers.find(
                    (item) => item.id === customerId,
                  );
                  if (customer) setPayCustomer(customer);
                }}
                onDetails={(customerId) => {
                  const customer = customers.find(
                    (item) => item.id === customerId,
                  );
                  if (customer) setDetailsCustomer(customer);
                }}
                followUpEnabled={followUpEnabled}
                pluginSettingError={pluginSettingError}
                onContact={(contact, action) =>
                  void contactCustomer(contact, action)
                }
              />
            ) : tab === "customers" ? (
              <FlatList
                data={filteredCustomers}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={customerHeader}
                refreshing={refreshing}
                onRefresh={reload}
                ItemSeparatorComponent={() => <View style={styles.divider} />}
                ListEmptyComponent={
                  <View style={styles.center}>
                    <ThemedText type="small" style={{ color: MUTED }}>
                      {search.trim()
                        ? "No customers match your search. Try another name, code, or phone."
                        : "No customers yet. Tap + to add one."}
                    </ThemedText>
                    {search.trim() ? (
                      <Pressable
                        onPress={() => setSearch("")}
                        style={styles.retryButton}>
                        <ThemedText type="linkPrimary">Clear search</ThemedText>
                      </Pressable>
                    ) : null}
                  </View>
                }
                renderItem={({ item }) => (
                  <CustomerRow
                    customer={item}
                    onCall={() => contactCustomer(item.contact_number, "tel")}
                    onMessage={() => contactCustomer(item.contact_number, "sms")}
                    onEdit={() => {
                      setEditingCustomer(item);
                      setCustomerForm(true);
                    }}
                    onDelete={() => confirmDeleteCustomer(item)}
                  />
                )}
                ListFooterComponent={<View style={{ height: BottomTabInset + 90 }} />}
              />
            ) : (
              <GroupsTab
                groups={groups}
                customers={customers}
                listHeader={customerHeader}
                refreshing={refreshing}
                onRefresh={reload}
                onAdd={() => {
                  setEditingGroup(null);
                  setGroupForm(true);
                }}
                search={search}
                onClearSearch={() => setSearch("")}
                onEdit={(g) => {
                  setEditingGroup(g);
                  setGroupForm(true);
                }}
                onDelete={confirmDeleteGroup}
              />
            )}
            {refreshing ? <StoreSkeletonOverlay variant="list" /> : null}
          </View>
        )}

        {/* Floating add button (hidden on utang tab, which has its own) */}
        {mode === "customers" ? (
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
        customers={customers}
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
        visible={payCustomer != null}
        customer={payCustomer}
        onClose={() => setPayCustomer(null)}
        onPaid={() => {
          load();
        }}
      />

      <DebtDetailsModal
        key={detailsCustomer?.id ?? "no-customer"}
        visible={detailsCustomer != null}
        customer={detailsCustomer}
        onClose={() => setDetailsCustomer(null)}
      />
    </View>
  );

  function confirmDeleteCustomer(customer: Customer) {
    showAlert(
      "Delete customer",
      `Delete "${customer.first_name} ${customer.last_name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const res = await routes.customers.remove(customer.id);
            if (!res.ok) showAlert("Error", res.error);
            else load();
          },
        },
      ],
    );
  }

  async function contactCustomer(
    contactNumber: string | null,
    action: "tel" | "sms",
  ) {
    const digits = normalizePhone(contactNumber ?? "");
    if (!digits) return;
    const phone = contactNumber?.trim().startsWith("+")
      ? `+${digits}`
      : digits;
    try {
      await Linking.openURL(`${action}:${phone}`);
    } catch (caught) {
      showAlert(
        action === "tel" ? "Unable to call customer" : "Unable to message customer",
        caught instanceof Error ? caught.message : String(caught),
      );
    }
  }

  function confirmDeleteGroup(group: CustomerGroup) {
    showAlert(
      "Delete group",
      `Delete "${group.group_name}" and all its members?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const res = await routes.customerGroups.remove(group.id);
            if (!res.ok) showAlert("Error", res.error);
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
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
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
  onCall,
  onMessage,
  onEdit,
  onDelete,
}: {
  customer: Customer;
  onCall: () => void;
  onMessage: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.customerRow}>
      <View style={styles.productAvatar}>
        {customer.gender ? (
          <Image
            source={CUSTOMER_PROFILE_IMAGES[customer.gender]}
            accessibilityLabel={`${customer.gender} customer profile`}
            resizeMode="cover"
            style={styles.customerProfileImage}
          />
        ) : (
          <ThemedText type="subtitle" style={styles.productAvatarText}>
            {customer.first_name.charAt(0).toUpperCase()}
          </ThemedText>
        )}
      </View>
      <Pressable
        onPress={onEdit}
        onLongPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${customer.first_name} ${customer.last_name}`}
        style={({ pressed }) => [
          styles.customerRowMain,
          pressed && styles.rowPressed,
        ]}>
        <View style={styles.rowMiddle}>
          <ThemedText
            type="smallBold"
            style={styles.productName}
            numberOfLines={1}
            translate={false}>
            {customer.first_name} {customer.last_name}
          </ThemedText>
          <ThemedText type="small" style={{ color: MUTED }} translate={false}>
            {customer.customer_code}
          </ThemedText>
          {customer.contact_number ? (
            <ThemedText type="small" style={{ color: MUTED }} translate={false}>
              {customer.contact_number}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.rowRight}>
          <ThemedText type="small" style={{ color: MUTED }}>
            ₱{customer.credit_limit.toFixed(0)} limit
          </ThemedText>
          <ThemedText style={styles.chevron}>›</ThemedText>
        </View>
      </Pressable>
      {customer.contact_number ? (
        <View style={styles.customerContactActions}>
          <Pressable
            onPress={onCall}
            accessibilityRole="button"
            accessibilityLabel={`Call ${customer.first_name} ${customer.last_name}`}
            style={styles.customerContactButton}>
            <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
              Call
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={onMessage}
            accessibilityRole="button"
            accessibilityLabel={`Message ${customer.first_name} ${customer.last_name}`}
            style={styles.customerContactButton}>
            <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
              Message
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function GroupsTab({
  groups,
  customers,
  search,
  onClearSearch,
  listHeader,
  refreshing,
  onRefresh,
  onAdd,
  onEdit,
  onDelete,
}: {
  groups: CustomerGroup[];
  customers: Customer[];
  search: string;
  onClearSearch: () => void;
  listHeader: ReactElement | undefined;
  refreshing: boolean;
  onRefresh: () => void;
  onAdd: () => void;
  onEdit: (g: CustomerGroup) => void;
  onDelete: (g: CustomerGroup) => void;
}) {
  const showAlert = useAppAlert();
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [members, setMembers] = useState<Record<number, CustomerGroupMember[]>>(
    {},
  );
  const [addingMember, setAddingMember] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<number | null>(null);
  const [savingMember, setSavingMember] = useState(false);
  const [memberCounts, setMemberCounts] = useState<Record<number, number>>({});

  useEffect(() => {
    let active = true;
    routes.customerGroupMembers
      .list()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          showAlert("Error", result.error);
          return;
        }
        const counts: Record<number, number> = {};
        for (const member of result.data) {
          counts[member.group_id] = (counts[member.group_id] ?? 0) + 1;
        }
        setMemberCounts(counts);
      })
      .catch((caught: unknown) => {
        if (active) {
          showAlert(
            "Error",
            caught instanceof Error ? caught.message : String(caught),
          );
        }
      });
    return () => {
      active = false;
    };
  }, [groups, showAlert]);

  useFocusEffect(
    useCallback(() => {
      // nothing extra; members loaded on expand
    }, []),
  );

  async function toggle(group: CustomerGroup) {
    if (activeGroupId === group.id) {
      closeGroupModal();
      return;
    }
    setActiveGroupId(group.id);
    setAddingMember(false);
    setSelectedCustomer(null);
    if (!members[group.id]) {
      const res = await routes.customerGroupMembers.listByGroup(group.id);
      if (res.ok) {
        setMembers((prev) => ({ ...prev, [group.id]: res.data }));
      }
    }
  }

  async function handleAddMember() {
    const groupId = activeGroupId;
    if (groupId == null || selectedCustomer == null) return;
    setSavingMember(true);
    try {
      const res = await routes.customerGroupMembers.create({
        group_id: groupId,
        customer_id: selectedCustomer,
      });
      if (!res.ok) {
        showAlert("Error", res.error);
        return;
      }
      const refreshed = await routes.customerGroupMembers.listByGroup(groupId);
      if (refreshed.ok) {
        setMembers((prev) => ({ ...prev, [groupId]: refreshed.data }));
        setMemberCounts((prev) => ({ ...prev, [groupId]: refreshed.data.length }));
      }
      setAddingMember(false);
      setSelectedCustomer(null);
    } finally {
      setSavingMember(false);
    }
  }

  function closeGroupModal() {
    if (savingMember) return;
    setActiveGroupId(null);
    setAddingMember(false);
    setSelectedCustomer(null);
  }

  function cancelAddMember() {
    if (savingMember) return;
    setAddingMember(false);
    setSelectedCustomer(null);
  }

  async function handleRemoveMember(groupId: number, customerId: number) {
    const res = await routes.customerGroupMembers.removeByGroupAndCustomer(
      groupId,
      customerId,
    );
    if (!res.ok) {
      showAlert("Error", res.error);
      return;
    }
    const refreshed = await routes.customerGroupMembers.listByGroup(groupId);
    if (refreshed.ok) {
      setMembers((prev) => ({ ...prev, [groupId]: refreshed.data }));
      setMemberCounts((prev) => ({ ...prev, [groupId]: refreshed.data.length }));
    }
  }

  const selectedGroup = groups.find((group) => group.id === activeGroupId);
  const availableCustomers =
    activeGroupId === null
      ? []
      : customers.filter(
          (customer) =>
            !(members[activeGroupId] ?? []).some(
              (member) => member.customer_id === customer.id,
            ),
        );
  const selectedMembers =
    activeGroupId === null ? [] : (members[activeGroupId] ?? []);
  const { language } = useAppLanguage();
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleGroups = groups.filter((group) =>
    `${group.group_name} ${group.description ?? ""}`
      .toLocaleLowerCase()
      .includes(normalizedSearch),
  );

  return (
    <>
      <FlatList
        data={visibleGroups}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <View style={styles.center}>
            <ThemedText type="small" style={{ color: MUTED }}>
              {normalizedSearch
                ? "No groups match your search. Try another group name."
                : "No groups yet. Tap + to create one."}
            </ThemedText>
            {normalizedSearch ? (
              <Pressable
                onPress={onClearSearch}
                accessibilityRole="button"
                style={styles.retryButton}>
                <ThemedText type="linkPrimary">Clear search</ThemedText>
              </Pressable>
            ) : null}
          </View>
        }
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
                <ThemedText type="smallBold" style={styles.productName} translate={false}>
                  {item.group_name}
                </ThemedText>
                <View style={styles.groupCardMeta}>
                  <ThemedText type="small" style={{ color: MUTED }}>
                    {`${memberCounts[item.id] ?? 0} ${translateText("members", language)}`}
                  </ThemedText>
                  {item.description ? (
                    <ThemedText
                      type="small"
                      style={{ color: MUTED }}
                      numberOfLines={1}
                      translate={false}>
                      {item.description}
                    </ThemedText>
                  ) : null}
                </View>
              </View>
              <View style={styles.rowRight}>
                <ThemedText style={styles.chevron}>›</ThemedText>
              </View>
            </Pressable>
          </View>
        )}
        ListFooterComponent={<View style={{ height: BottomTabInset + 90 }} />}
      />
      <Modal
        visible={activeGroupId !== null}
        transparent
        animationType="fade"
        onRequestClose={closeGroupModal}
      >
        <SafeAreaView
          style={styles.memberModalBackdrop}
          edges={["top", "bottom"]}
        >
          <ThemedView style={styles.memberModalCard}>
            <View style={styles.memberModalHeader}>
              {addingMember ? (
                <Pressable
                  onPress={cancelAddMember}
                  disabled={savingMember}
                  accessibilityRole="button"
                  accessibilityLabel="Back to group details"
                  hitSlop={8}
                  style={styles.memberModalClose}
                >
                  <ThemedText style={styles.memberModalCloseText}>‹</ThemedText>
                </Pressable>
              ) : null}
              <View style={styles.memberModalHeading}>
                <ThemedText
                  type="subtitle"
                  style={styles.memberModalTitle}
                >
                  {addingMember
                    ? "Add group member"
                    : selectedGroup?.group_name ?? "Group details"}
                </ThemedText>
                <ThemedText type="small" style={{ color: MUTED }}>
                  {addingMember
                    ? `Choose a customer for ${selectedGroup?.group_name ?? "this group"}.`
                    : selectedGroup?.description ?? "Manage group members."}
                </ThemedText>
              </View>
              <Pressable
                onPress={closeGroupModal}
                disabled={savingMember}
                accessibilityRole="button"
                accessibilityLabel="Close group details"
                hitSlop={8}
                style={styles.memberModalClose}
              >
                <ThemedText style={styles.memberModalCloseText}>×</ThemedText>
              </Pressable>
            </View>
            <ScrollView
              style={styles.memberModalScroll}
              contentContainerStyle={styles.memberModalList}
            >
              {addingMember ? (
                availableCustomers.length === 0 ? (
                  <ThemedText type="small" style={styles.memberEmpty}>
                    {customers.length === 0
                      ? "Add customers before adding group members."
                      : "All customers are already in this group."}
                  </ThemedText>
                ) : (
                  availableCustomers.map((customer) => {
                    const isSelected = selectedCustomer === customer.id;
                    return (
                      <Pressable
                        key={customer.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedCustomer(customer.id)}
                        style={[
                          styles.memberOption,
                          isSelected && styles.memberOptionActive,
                        ]}
                      >
                        <View style={styles.memberOptionCopy}>
                          <ThemedText type="smallBold" translate={false}>
                            {customer.first_name} {customer.last_name}
                          </ThemedText>
                          <ThemedText
                            type="small"
                            style={{ color: MUTED, fontSize: 11 }}
                            translate={false}
                          >
                            {customer.customer_code}
                          </ThemedText>
                        </View>
                        <View
                          style={[
                            styles.memberOptionIndicator,
                            isSelected && styles.memberOptionIndicatorActive,
                          ]}
                        >
                          {isSelected ? (
                            <ThemedText
                              type="smallBold"
                              style={{ color: "#FFFFFF" }}
                            >
                              ✓
                            </ThemedText>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })
                )
              ) : (
                selectedGroup ? (
                  <View style={styles.groupDetail}>
                    <ThemedText type="small" style={styles.groupOwnershipNote}>
                      Group membership is for organization only. The responsible
                      debtor is recorded on each debt.
                    </ThemedText>
                    <ThemedText
                      type="smallBold"
                      style={styles.memberSectionTitle}
                    >
                      Members ({selectedMembers.length})
                    </ThemedText>
                    {selectedMembers.length === 0 ? (
                      <ThemedText type="small" style={{ color: MUTED }}>
                        No members yet.
                      </ThemedText>
                    ) : (
                      selectedMembers.map((member) => {
                        const customer = customers.find(
                          (candidate) =>
                            candidate.id === member.customer_id,
                        );
                        return (
                          <View key={member.id} style={styles.memberRow}>
                            <ThemedText type="small" style={{ flex: 1 }} translate={false}>
                              {customer
                                ? `${customer.first_name} ${customer.last_name}`
                                : `Customer #${member.customer_id}`}
                            </ThemedText>
                            <Pressable
                              onPress={() =>
                                handleRemoveMember(
                                  selectedGroup.id,
                                  member.customer_id,
                                )
                              }
                              hitSlop={6}
                            >
                              <ThemedText
                                type="smallBold"
                                style={{ color: RED }}
                              >
                                Remove
                              </ThemedText>
                            </Pressable>
                          </View>
                        );
                      })
                    )}
                  </View>
                ) : (
                  <ThemedText type="small" style={styles.memberEmpty}>
                    This group is no longer available.
                  </ThemedText>
                )
              )}
            </ScrollView>
            {addingMember ? (
              <View style={styles.modalFooter}>
                <Pressable
                  onPress={cancelAddMember}
                  disabled={savingMember}
                  style={({ pressed }) => [
                    styles.footerButton,
                    styles.footerButtonOutline,
                    (pressed || savingMember) && styles.pressed,
                  ]}
                >
                  <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                    Cancel
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={handleAddMember}
                  disabled={selectedCustomer === null || savingMember}
                  style={({ pressed }) => [
                    styles.footerButton,
                    { backgroundColor: BRAND_PURPLE },
                    (pressed || selectedCustomer === null || savingMember) &&
                      styles.pressed,
                  ]}
                >
                  {savingMember ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                      Add member
                    </ThemedText>
                  )}
                </Pressable>
              </View>
            ) : (
              <View style={styles.memberModalActions}>
                <Pressable
                  onPress={() => {
                    setAddingMember(true);
                    setSelectedCustomer(null);
                  }}
                  style={({ pressed }) => [
                    styles.footerButton,
                    { backgroundColor: BRAND_PURPLE },
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                    + Add member
                  </ThemedText>
                </Pressable>
                <View style={styles.memberModalActionRow}>
                  <Pressable
                    disabled={!selectedGroup}
                    onPress={() => {
                      if (!selectedGroup) return;
                      closeGroupModal();
                      onEdit(selectedGroup);
                    }}
                    style={({ pressed }) => [
                      styles.memberModalActionButton,
                      styles.memberModalEditButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                      Edit group
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    disabled={!selectedGroup}
                    onPress={() => {
                      if (!selectedGroup) return;
                      closeGroupModal();
                      onDelete(selectedGroup);
                    }}
                    style={({ pressed }) => [
                      styles.memberModalActionButton,
                      styles.memberModalDeleteButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <ThemedText type="smallBold" style={{ color: RED }}>
                      Delete group
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            )}
          </ThemedView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function CustomerLoyaltyInsights({
  customers,
  sales,
  error,
  onCall,
  onMessage,
}: {
  customers: Customer[];
  sales: Sale[];
  error: string | null;
  onCall: (contact: string | null) => void;
  onMessage: (contact: string | null) => void;
}) {
  const { language } = useAppLanguage();
  const windows = getLoyaltyWindows();
  const totalsByCustomer = new Map<
    number,
    {
      recentPurchases: number;
      recentSpendCentavos: number;
      previousPurchases: number;
      previousLastPurchase: string | null;
      lifetimeSpendCentavos: number;
    }
  >();

  for (const sale of sales) {
    if (sale.customer_id == null) continue;
    const date = getSaleDateKey(sale.transaction_date);
    if (!date) continue;
    const amountCentavos = Math.round(Number(sale.total_amount) * 100);
    if (!Number.isFinite(amountCentavos)) continue;
    const summary = totalsByCustomer.get(sale.customer_id) ?? {
      recentPurchases: 0,
      recentSpendCentavos: 0,
      previousPurchases: 0,
      previousLastPurchase: null,
      lifetimeSpendCentavos: 0,
    };
    summary.lifetimeSpendCentavos += amountCentavos;
    if (date >= windows.recentStart && date <= windows.today) {
      summary.recentPurchases += 1;
      summary.recentSpendCentavos += amountCentavos;
    } else if (date >= windows.previousStart && date <= windows.previousEnd) {
      summary.previousPurchases += 1;
      if (!summary.previousLastPurchase || date > summary.previousLastPurchase) {
        summary.previousLastPurchase = date;
      }
    }
    totalsByCustomer.set(sale.customer_id, summary);
  }

  const activeCustomers = customers.filter((customer) => customer.status === "active");
  const frequentBuyers = activeCustomers
    .map((customer) => ({
      customer,
      summary: totalsByCustomer.get(customer.id),
    }))
    .filter(({ summary }) => (summary?.recentPurchases ?? 0) >= 3)
    .sort(
      (first, second) =>
        (second.summary?.recentPurchases ?? 0) -
          (first.summary?.recentPurchases ?? 0) ||
        (second.summary?.lifetimeSpendCentavos ?? 0) -
          (first.summary?.lifetimeSpendCentavos ?? 0),
    )
    .slice(0, 3);
  const followUpCandidates = activeCustomers
    .map((customer) => ({
      customer,
      summary: totalsByCustomer.get(customer.id),
    }))
    .filter(
      ({ summary }) =>
        (summary?.previousPurchases ?? 0) >= 3 &&
        (summary?.recentPurchases ?? 0) === 0,
    )
    .sort(
      (first, second) =>
        (second.summary?.previousPurchases ?? 0) -
        (first.summary?.previousPurchases ?? 0),
    )
    .slice(0, 3);

  return (
    <View style={styles.loyaltyCard}>
      <ThemedText type="smallBold" style={styles.loyaltyTitle}>
        Customer loyalty insights
      </ThemedText>
      {error ? (
        <ThemedText type="small" style={styles.errorText}>
          {translateText("Could not load purchase insights:", language)} {error}
        </ThemedText>
      ) : (
        <>
          <ThemedText type="smallBold" style={styles.loyaltySectionTitle}>
            Frequent buyers · last 30 days
          </ThemedText>
          {frequentBuyers.length === 0 ? (
            <ThemedText type="small" style={styles.loyaltyMuted}>
              No customers have made 3 or more purchases in the last 30 days.
            </ThemedText>
          ) : (
            frequentBuyers.map(({ customer, summary }) => (
              <View key={`frequent-${customer.id}`} style={styles.loyaltyRow}>
                <View style={styles.flex}>
                  <ThemedText
                    type="smallBold"
                    style={styles.loyaltyName}
                    translate={false}>
                    {customer.first_name} {customer.last_name}
                  </ThemedText>
                  <ThemedText type="small" style={styles.loyaltyMuted}>
                    {summary?.recentPurchases ?? 0}{" "}
                    {translateText("purchases in the last 30 days", language)} ·{" "}
                    {translateText("30-day sales", language)}{" "}
                    {formatPesos(summary?.recentSpendCentavos ?? 0)} ·{" "}
                    {translateText("lifetime sales", language)}{" "}
                    {formatPesos(summary?.lifetimeSpendCentavos ?? 0)}
                  </ThemedText>
                </View>
                {customer.contact_number ? (
                  <View style={styles.loyaltyActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${customer.first_name} ${customer.last_name}`}
                      onPress={() => onCall(customer.contact_number)}
                      style={styles.loyaltyAction}>
                      <ThemedText type="smallBold" style={styles.loyaltyActionText}>
                        Call
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Message ${customer.first_name} ${customer.last_name}`}
                      onPress={() => onMessage(customer.contact_number)}
                      style={styles.loyaltyAction}>
                      <ThemedText type="smallBold" style={styles.loyaltyActionText}>
                        Message
                      </ThemedText>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))
          )}

          <ThemedText type="smallBold" style={styles.loyaltySectionTitle}>
            Customers to follow up
          </ThemedText>
          <ThemedText type="small" style={styles.loyaltyMuted}>
            3+ purchases in the previous 30 days and none in the most recent 30 days.
          </ThemedText>
          {followUpCandidates.length === 0 ? (
            <ThemedText type="small" style={styles.loyaltyMuted}>
              No follow-up candidates right now.
            </ThemedText>
          ) : (
            followUpCandidates.map(({ customer, summary }) => (
              <View key={`follow-up-${customer.id}`} style={styles.loyaltyRow}>
                <View style={styles.flex}>
                  <ThemedText
                    type="smallBold"
                    style={styles.loyaltyName}
                    translate={false}>
                    {customer.first_name} {customer.last_name}
                  </ThemedText>
                  <ThemedText type="small" style={styles.loyaltyMuted}>
                    {translateText("Last purchase", language)}{" "}
                    {summary?.previousLastPurchase
                      ? formatDate(summary.previousLastPurchase, language)
                      : "—"}{" "}
                    ·{" "}
                    {formatPesos(summary?.lifetimeSpendCentavos ?? 0)}{" "}
                    {translateText("lifetime sales", language)}
                  </ThemedText>
                </View>
                {customer.contact_number ? (
                  <View style={styles.loyaltyActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${customer.first_name} ${customer.last_name}`}
                      onPress={() => onCall(customer.contact_number)}
                      style={styles.loyaltyAction}>
                      <ThemedText type="smallBold" style={styles.loyaltyActionText}>
                        Call
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Message ${customer.first_name} ${customer.last_name}`}
                      onPress={() => onMessage(customer.contact_number)}
                      style={styles.loyaltyAction}>
                      <ThemedText type="smallBold" style={styles.loyaltyActionText}>
                        Message
                      </ThemedText>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </>
      )}
    </View>
  );
}

function getLoyaltyWindows() {
  const todayDate = new Date();
  const today = getTodayDateKey();
  const offsetKey = (offset: number) => {
    const date = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
    date.setDate(date.getDate() + offset);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  };
  return {
    today,
    recentStart: offsetKey(-29),
    previousStart: offsetKey(-59),
    previousEnd: offsetKey(-30),
  };
}

function getSaleDateKey(value: string): string | null {
  const dateOnly = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  if (dateOnly && !hasTimezone) return dateOnly[1];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function UtangTab({
  debtAccounts,
  customers,
  search,
  onSearch,
  refreshing,
  onRefresh,
  onAdd,
  onAddOpeningBalance,
  onPay,
  onDetails,
  followUpEnabled,
  pluginSettingError,
  onContact,
}: {
  debtAccounts: DebtAccountSummary[];
  customers: Customer[];
  search: string;
  onSearch: (value: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onAdd: () => void;
  onAddOpeningBalance: () => void;
  onPay: (customerId: number) => void;
  onDetails: (customerId: number) => void;
  followUpEnabled: boolean;
  pluginSettingError: string | null;
  onContact: (contact: string | null, action: "tel" | "sms") => void;
}) {
  const { language } = useAppLanguage();
  const [accountFilter, setAccountFilter] =
    useState<DebtAccountFilter>("ALL");
  const [accountSort, setAccountSort] =
    useState<DebtAccountSort>("BALANCE");
  const effectiveAccountFilter =
    !followUpEnabled && accountFilter === "DUE_SOON" ? "ALL" : accountFilter;
  const totalOutstanding = debtAccounts.reduce(
    (total, account) => total + account.outstanding_centavos,
    0,
  );
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleAccounts = debtAccounts
    .filter((account) => {
      const matchesSearch =
        !normalizedSearch ||
        `${account.first_name} ${account.last_name} ${account.customer_code} ${account.contact_number ?? ""}`
          .toLocaleLowerCase()
          .includes(normalizedSearch);
      const isOverdue = account.overdue_centavos > 0;
      const matchesFilter =
        effectiveAccountFilter === "ALL" ||
        (effectiveAccountFilter === "OWES" && account.outstanding_centavos > 0) ||
        (effectiveAccountFilter === "PAID" && account.outstanding_centavos === 0) ||
        (effectiveAccountFilter === "OVERDUE" && isOverdue) ||
        (effectiveAccountFilter === "DUE_SOON" && account.upcoming_due_centavos > 0);
      return matchesSearch && matchesFilter;
    })
    .sort((first, second) => {
      if (accountSort === "BALANCE") {
        return second.outstanding_centavos - first.outstanding_centavos;
      }
      const firstDate =
        accountSort === "OLDEST"
          ? first.oldest_unpaid_date
          : first.last_activity_date;
      const secondDate =
        accountSort === "OLDEST"
          ? second.oldest_unpaid_date
          : second.last_activity_date;
      if (!firstDate && secondDate) return 1;
      if (firstDate && !secondDate) return -1;
      if (firstDate && secondDate) {
        return accountSort === "OLDEST"
          ? firstDate.localeCompare(secondDate)
          : secondDate.localeCompare(firstDate);
      }
      return `${first.first_name} ${first.last_name}`.localeCompare(
        `${second.first_name} ${second.last_name}`,
      );
    });
  const accountFilterOptions: [DebtAccountFilter, string][] = [
    ["ALL", "All"],
    ["OWES", "Owes"],
    ["PAID", "Paid"],
    ["OVERDUE", "Overdue"],
  ];
  if (followUpEnabled) {
    accountFilterOptions.push(["DUE_SOON", "Due soon (14d)"]);
  }

  return (
    <FlatList
      data={visibleAccounts}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.listContent}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ItemSeparatorComponent={() => <View style={styles.divider} />}
      ListHeaderComponent={
        <View>
          <View style={styles.debtHero}>
            <View style={styles.debtHeroCopy}>
              <ThemedText type="smallBold" style={styles.debtHeroKicker}>
                CREDIT OVERVIEW
              </ThemedText>
              <ThemedText type="smallBold" style={styles.debtHeroTitle}>
                Keep every balance clear
              </ThemedText>
              <ThemedText type="small" style={styles.debtHeroText}>
                Track customer credit and payments in one place.
              </ThemedText>
              <View style={styles.debtHeroStats}>
                <View style={styles.debtHeroStat}>
                  <ThemedText type="smallBold" style={styles.debtHeroStatValue}>
                    {debtAccounts.length}
                  </ThemedText>
                  <ThemedText style={styles.debtHeroStatLabel}>
                    accounts
                  </ThemedText>
                </View>
                <View style={styles.debtHeroStat}>
                  <ThemedText
                    type="smallBold"
                    style={styles.debtHeroStatValue}
                    numberOfLines={1}
                  >
                    {formatPesos(totalOutstanding)}
                  </ThemedText>
                  <ThemedText style={styles.debtHeroStatLabel}>
                    outstanding
                  </ThemedText>
                </View>
              </View>
            </View>
            <Image
              source={require("@/assets/images/debt-hero.webp")}
              accessibilityLabel="Illustration of a debt ledger"
              resizeMode="contain"
              style={styles.debtHeroImage}
            />
          </View>
          <View style={styles.debtActions}>
            <Pressable
              accessibilityRole="button"
              onPress={onAdd}
              style={({ pressed }) => [
                styles.debtActionPrimary,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.debtActionCopy}>
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Record product utang
                </ThemedText>
                <ThemedText type="small" style={styles.debtActionPrimaryHint}>
                  Add items from your inventory
                </ThemedText>
              </View>
              <ThemedText style={styles.debtActionArrow}>›</ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onAddOpeningBalance}
              style={({ pressed }) => [
                styles.debtActionSecondary,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.debtActionCopy}>
                <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                  Add existing balance
                </ThemedText>
                <ThemedText type="small" style={{ color: MUTED }}>
                  Enter a balance from paper records
                </ThemedText>
              </View>
              <ThemedText style={styles.debtActionSecondaryArrow}>
                ›
              </ThemedText>
            </Pressable>
          </View>
          {followUpEnabled ? (
            <View style={styles.followUpCard}>
              <ThemedText type="smallBold" style={styles.loyaltyTitle}>
                Utang follow-up
              </ThemedText>
              <ThemedText type="small" style={styles.loyaltyMuted}>
                Upcoming payments within 14 days and overdue balances.
              </ThemedText>
              <View style={styles.followUpSummaryRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAccountFilter("DUE_SOON")}
                  style={styles.followUpSummaryItem}>
                  <ThemedText type="smallBold" style={styles.amberText}>
                    Due soon · 14 days
                  </ThemedText>
                  <ThemedText type="smallBold" style={styles.followUpAmount}>
                    {formatPesos(
                      debtAccounts.reduce(
                        (total, account) => total + account.upcoming_due_centavos,
                        0,
                      ),
                    )}
                  </ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAccountFilter("OVERDUE")}
                  style={styles.followUpSummaryItem}>
                  <ThemedText type="smallBold" style={styles.overdueText}>
                    Overdue
                  </ThemedText>
                  <ThemedText type="smallBold" style={styles.followUpAmount}>
                    {formatPesos(
                      debtAccounts.reduce(
                        (total, account) => total + account.overdue_centavos,
                        0,
                      ),
                    )}
                  </ThemedText>
                </Pressable>
              </View>
              {pluginSettingError ? (
                <ThemedText type="small" style={styles.errorText}>
                  {translateText(
                    "Utang follow-up setting could not be loaded:",
                    language,
                  )}{" "}
                  {pluginSettingError}
                </ThemedText>
              ) : null}
            </View>
          ) : pluginSettingError ? (
            <ThemedText type="small" style={styles.errorText}>
              {translateText(
                "Utang follow-up setting could not be loaded:",
                language,
              )}{" "}
              {pluginSettingError}
            </ThemedText>
          ) : null}
          <View style={styles.searchWrap}>
            <View style={styles.searchBox}>
              <ThemedText style={styles.searchIcon}>⌕</ThemedText>
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={onSearch}
                placeholder="Search name, code, or phone"
                accessibilityLabel={translateText(
                  "Search name, code, or phone",
                  language,
                )}
                placeholderTextColor={MUTED}
                returnKeyType="search"
              />
            </View>
          </View>
          <ThemedText type="smallBold" style={styles.filterLabel}>
            Filter accounts
          </ThemedText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {accountFilterOptions.map(([value, label]) => (
              <PillButton
                key={value}
                label={label}
                active={effectiveAccountFilter === value}
                onPress={() => setAccountFilter(value)}
              />
            ))}
          </ScrollView>
          <View style={styles.sortRow}>
            <ThemedText type="smallBold" style={styles.filterLabel}>
              Sort by
            </ThemedText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {([
                ["BALANCE", "Largest balance"],
                ["OLDEST", "Oldest debt"],
                ["RECENT", "Recent activity"],
              ] as const).map(([value, label]) => (
                <PillButton
                  key={value}
                  label={label}
                  active={accountSort === value}
                  onPress={() => setAccountSort(value)}
                />
              ))}
            </ScrollView>
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.debtEmptyCard}>
          <ThemedText type="smallBold" style={styles.debtEmptyTitle}>
            {debtAccounts.length === 0
              ? "No customer debts recorded yet"
              : "No debt accounts match these filters"}
          </ThemedText>
          <ThemedText type="small" style={styles.debtEmptyText}>
            {debtAccounts.length === 0
              ? "Use either action above to record a product utang or an existing balance."
              : "Try another search or filter to see more accounts."}
          </ThemedText>
          {debtAccounts.length === 0 ? (
            <View style={styles.emptyStateActions}>
              <Pressable
                onPress={onAdd}
                accessibilityRole="button"
                style={styles.emptyStateAction}>
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Record a debt
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={onAddOpeningBalance}
                accessibilityRole="button"
                style={[styles.emptyStateAction, styles.emptyStateActionOutline]}>
                <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                  Add existing balance
                </ThemedText>
              </Pressable>
            </View>
          ) : null}
          {debtAccounts.length > 0 ? (
            <Pressable
              onPress={() => {
                onSearch("");
                setAccountFilter("ALL");
              }}
              style={styles.retryButton}
            >
              <ThemedText type="linkPrimary">Clear search and filters</ThemedText>
            </Pressable>
          ) : null}
        </View>
      }
      renderItem={({ item }) => {
        const customer = customers.find((c) => c.id === item.customer_id);
        if (!customer) return null;
        const hasBalance = item.outstanding_centavos > 0;
        const isOverdue = item.overdue_centavos > 0;
        const isDueSoon = item.upcoming_due_centavos > 0;
        return (
          <View style={styles.debtAccountCard}>
            <View style={styles.debtAccountSummary}>
              <View style={styles.productAvatar}>
                <ThemedText type="subtitle" style={styles.productAvatarText}>
                  {customer.first_name.charAt(0).toUpperCase()}
                </ThemedText>
              </View>
              <View style={styles.debtAccountCopy}>
                <ThemedText
                  type="smallBold"
                  style={styles.productName}
                  numberOfLines={1}
                  translate={false}
                >
                  {customer.first_name} {customer.last_name}
                </ThemedText>
                {item.customer_code || customer.contact_number ? (
                  <ThemedText type="small" style={{ color: MUTED }}>
                    {[item.customer_code, customer.contact_number]
                      .filter(Boolean)
                      .join(" · ")}
                  </ThemedText>
                ) : null}
                <ThemedText type="small" style={{ color: MUTED }}>
                  {translateText(
                    `${item.obligation_count} ${
                      item.obligation_count === 1 ? "debt record" : "debt records"
                    }`,
                    language,
                  )}
                  {item.last_obligation_date
                    ? ` · Latest ${formatDate(item.last_obligation_date, language)}`
                    : ""}
                </ThemedText>
                <ThemedText type="smallBold" style={{ color: INK }}>
                  Balance: {formatPesos(item.outstanding_centavos)}
                </ThemedText>
                {isOverdue ? (
                  <ThemedText type="smallBold" style={{ color: RED }}>
                    {translateText("Overdue:", language)}{" "}
                    {formatPesos(item.overdue_centavos)}
                  </ThemedText>
                ) : item.next_due_date && hasBalance ? (
                  <ThemedText type="small" style={{ color: MUTED }}>
                    {translateText("Next due:", language)}{" "}
                    {formatDate(item.next_due_date, language)}
                  </ThemedText>
                ) : null}
                {followUpEnabled && isDueSoon ? (
                  <ThemedText type="smallBold" style={styles.amberText}>
                    {translateText("Due within 14 days:", language)}{" "}
                    {formatPesos(item.upcoming_due_centavos)}
                    {item.upcoming_due_date
                      ? ` · ${formatDate(item.upcoming_due_date, language)}`
                      : ""}
                  </ThemedText>
                ) : null}
              </View>
              <View
                style={[
                  styles.stockPill,
                  {
                    backgroundColor: isOverdue
                      ? RED_BG
                      : hasBalance
                        ? AMBER_BG
                        : GREEN_BG,
                  },
                ]}>
                <ThemedText
                  type="smallBold"
                  style={{
                    color: isOverdue ? RED : hasBalance ? AMBER : GREEN,
                  }}>
                  {translateText(
                    isOverdue ? "Overdue" : hasBalance ? "Owes" : "Paid",
                    language,
                  )}
                </ThemedText>
              </View>
            </View>
            <View style={styles.debtAccountActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onDetails(item.customer_id)}
                style={({ pressed }) => [
                  styles.debtAccountButton,
                  styles.debtAccountSecondaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                  Details
                </ThemedText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => onPay(item.customer_id)}
                style={({ pressed }) => [
                  styles.debtAccountButton,
                  styles.debtAccountPrimaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  {hasBalance ? "Pay / history" : "History"}
                </ThemedText>
              </Pressable>
            </View>
            {followUpEnabled && item.contact_number ? (
              <View style={styles.debtContactActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Call ${customer.first_name} ${customer.last_name}`}
                  onPress={() => onContact(item.contact_number, "tel")}
                  style={styles.debtContactButton}>
                  <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                    Call customer
                  </ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Message ${customer.first_name} ${customer.last_name}`}
                  onPress={() => onContact(item.contact_number, "sms")}
                  style={styles.debtContactButton}>
                  <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                    Message customer
                  </ThemedText>
                </Pressable>
              </View>
            ) : null}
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

function normalizePhone(value: string): string {
  return value.replace(/\D/g, "");
}

function areSimilarCustomerNames(first: string, second: string): boolean {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  const normalizedFirst = normalize(first);
  const normalizedSecond = normalize(second);
  if (!normalizedFirst || !normalizedSecond) return false;
  if (normalizedFirst === normalizedSecond) return true;
  if (
    normalizedFirst.split(" ").reverse().join(" ") === normalizedSecond
  ) {
    return true;
  }
  if (Math.abs(normalizedFirst.length - normalizedSecond.length) > 1) {
    return false;
  }
  const distance: number[][] = Array.from(
    { length: normalizedFirst.length + 1 },
    () => Array(normalizedSecond.length + 1).fill(0),
  );
  for (let row = 0; row <= normalizedFirst.length; row += 1) {
    distance[row][0] = row;
  }
  for (let column = 0; column <= normalizedSecond.length; column += 1) {
    distance[0][column] = column;
  }
  for (let row = 1; row <= normalizedFirst.length; row += 1) {
    for (let column = 1; column <= normalizedSecond.length; column += 1) {
      const replacementCost =
        normalizedFirst[row - 1] === normalizedSecond[column - 1] ? 0 : 1;
      distance[row][column] = Math.min(
        distance[row - 1][column] + 1,
        distance[row][column - 1] + 1,
        distance[row - 1][column - 1] + replacementCost,
      );
    }
  }
  return distance[normalizedFirst.length][normalizedSecond.length] <= 1;
}

function getTodayDateKey(): string {
  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
}

function CustomerFormModal({
  visible,
  customer,
  customers,
  onClose,
  onSaved,
  onDelete,
}: {
  visible: boolean;
  customer: Customer | null;
  customers: Customer[];
  onClose: () => void;
  onSaved: () => void;
  onDelete: (c: Customer) => void;
}) {
  const theme = useTheme();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<CustomerGender | null>(null);
  const [contact, setContact] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initializedFor, setInitializedFor] = useState<number | null>(null);

  const targetId = customer?.id ?? -1;
  if (visible && initializedFor !== targetId) {
    setInitializedFor(targetId);
    setFirstName(customer?.first_name ?? "");
    setLastName(customer?.last_name ?? "");
    setGender(customer?.gender ?? null);
    setContact(customer?.contact_number ?? "");
    setAddress(customer?.address ?? "");
    setError(null);
  }

  const duplicateMatches = customers.filter((candidate) => {
    if (candidate.id === customer?.id) return false;
    const samePhone =
      normalizePhone(contact) !== "" &&
      normalizePhone(contact).length >= 7 &&
      normalizePhone(candidate.contact_number ?? "") === normalizePhone(contact);
    const similarName =
      firstName.trim().length > 0 &&
      lastName.trim().length > 0 &&
      areSimilarCustomerNames(
        `${firstName} ${lastName}`,
        `${candidate.first_name} ${candidate.last_name}`,
      );
    return samePhone || similarName;
  });

  async function handleSave() {
    setError(null);
    if (!firstName.trim()) return setError("First name is required");
    if (!lastName.trim()) return setError("Last name is required");
    if (!customer && gender === null) return setError("Select a gender");
    setSaving(true);
    try {
      const payload = {
        customer_code: customer?.customer_code,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        contact_number: contact.trim() || null,
        address: address.trim() || null,
        credit_limit: customer?.credit_limit ?? 0,
      };
      const res = customer
        ? await routes.customers.update(customer.id, {
            ...payload,
            gender: gender ?? customer.gender,
          })
        : gender === null
          ? null
          : await routes.customers.create({ ...payload, gender });
      if (res === null) {
        setError("Select a gender");
        return;
      }
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (!customer) {
        setFirstName("");
        setLastName("");
        setGender(null);
        setContact("");
        setAddress("");
        setError(null);
        setInitializedFor(null);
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
            <View style={styles.customerProfilePreview}>
              <View style={styles.customerProfilePreviewAvatar}>
                {gender ? (
                  <Image
                    source={CUSTOMER_PROFILE_IMAGES[gender]}
                    accessibilityLabel={`${gender} customer profile`}
                    resizeMode="contain"
                    style={styles.customerProfilePreviewImage}
                  />
                ) : (
                  <ThemedText
                    type="subtitle"
                    style={styles.customerProfilePreviewInitial}
                  >
                    {firstName.trim().charAt(0).toUpperCase() || "?"}
                  </ThemedText>
                )}
              </View>
              <View style={styles.customerProfilePreviewCopy}>
                <ThemedText
                  type="smallBold"
                  style={styles.customerProfilePreviewTitle}
                >
                  Customer profile
                </ThemedText>
                <ThemedText
                  type="small"
                  style={styles.customerProfilePreviewSubtitle}
                >
                  {gender
                    ? `${gender[0].toUpperCase()}${gender.slice(1)} profile photo`
                    : "Choose a gender to load a profile photo"}
                </ThemedText>
              </View>
            </View>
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
            <Field label="Gender">
              <View style={styles.genderOptions}>
                {CUSTOMER_GENDER_OPTIONS.map((option) => {
                  const selected = gender === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityLabel={option.label}
                      accessibilityState={{ selected }}
                      onPress={() => setGender(option.value)}
                      style={[
                        styles.genderOption,
                        selected && styles.genderOptionActive,
                      ]}
                    >
                      <Image
                        source={CUSTOMER_PROFILE_IMAGES[option.value]}
                        accessible={false}
                        resizeMode="contain"
                        style={styles.genderOptionImage}
                      />
                      <ThemedText
                        type="smallBold"
                        style={{
                          color: selected ? BRAND_PURPLE : MUTED,
                        }}
                        translate={false}>
                        {option.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </Field>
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

            {duplicateMatches.length > 0 ? (
              <View style={styles.duplicateWarning}>
                <ThemedText type="smallBold" style={styles.duplicateWarningTitle}>
                  Possible duplicate customer
                </ThemedText>
                <ThemedText type="small" style={styles.duplicateWarningText}>
                  Check these existing records before saving. You can still add
                  this customer if they are different people.
                </ThemedText>
                {duplicateMatches.map((candidate) => {
                  const samePhone =
                    normalizePhone(contact) !== "" &&
                    normalizePhone(contact).length >= 7 &&
                    normalizePhone(candidate.contact_number ?? "") ===
                      normalizePhone(contact);
                  return (
                    <View key={candidate.id} style={styles.duplicateMatch}>
                      <ThemedText
                        type="smallBold"
                        style={styles.duplicateWarningText}
                        translate={false}>
                        {candidate.first_name} {candidate.last_name}
                      </ThemedText>
                      <ThemedText type="small" style={styles.duplicateWarningText}>
                        {samePhone ? "same phone number" : "similar name"}
                        {candidate.contact_number
                          ? ` · ${candidate.contact_number}`
                          : ""}
                      </ThemedText>
                    </View>
                  );
                })}
              </View>
            ) : null}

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
      if (!group) {
        setName("");
        setDescription("");
        setError(null);
        setInitializedFor(null);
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
  const { language } = useAppLanguage();
  const theme = useTheme();
  const [mode, setMode] = useState<"INDIVIDUAL" | "COMMON">("INDIVIDUAL");
  const [description, setDescription] = useState("");
  const [sourceReference, setSourceReference] = useState("");
  const [obligationDate, setObligationDate] = useState(getTodayDateInput);
  const [total, setTotal] = useState("");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [payerId, setPayerId] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // group members for COMMON mode payer selection
  const [groupMembers, setGroupMembers] = useState<Customer[]>([]);
  const responsibleDebtorId =
    mode === "INDIVIDUAL" ? customerId : payerId;
  const responsibleDebtor = customers.find(
    (customer) => customer.id === responsibleDebtorId,
  );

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
    setDescription("");
    setSourceReference("");
    setObligationDate(getTodayDateInput());
    setTotal("");
    setCustomerId(null);
    setGroupId(null);
    setPayerId(null);
    setGroupMembers([]);
    setReviewing(false);
    setError(null);
  }

  const [wasVisible, setWasVisible] = useState(false);
  if (visible && !wasVisible) {
    setWasVisible(true);
    resetForOpen();
  } else if (!visible && wasVisible) {
    setWasVisible(false);
  }

  function validateBalance(): number | null {
    const amount = parseFloat(total);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a balance greater than ₱0.00");
      return null;
    }
    if (!parseDateInput(obligationDate)) {
      setError("Enter a valid date using YYYY-MM-DD.");
      return null;
    }

    const responsibleCustomerId =
      mode === "INDIVIDUAL" ? customerId : payerId;
    if (responsibleCustomerId == null) {
      setError(
        mode === "INDIVIDUAL"
          ? "Select a responsible debtor"
          : "Select the responsible debtor",
      );
      return null;
    }
    if (mode === "COMMON" && groupId == null) {
      setError("Select a group");
      return null;
    }
    return Math.round(amount * 100);
  }

  function handleReview() {
    setError(null);
    if (validateBalance() == null) return;
    setReviewing(true);
  }

  async function handleSave() {
    setError(null);
    const amountCentavos = validateBalance();
    if (amountCentavos == null) return;
    const responsibleCustomerId =
      mode === "INDIVIDUAL" ? customerId : payerId;
    if (responsibleCustomerId == null) return;
    setSaving(true);
    try {
      const res = await routes.debtLedger.create({
        customer_id: responsibleCustomerId,
        debt_type: mode,
        group_id: mode === "COMMON" ? groupId : null,
        description: description.trim() || null,
        source_reference: sourceReference.trim() || null,
        obligation_date: obligationDate,
        items: [],
        opening_balance_centavos: amountCentavos,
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
        <ModalHeader title="Record existing balance" />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.formContent}>
            {reviewing ? (
              <View style={styles.debtDetailCard}>
                <ThemedText type="smallBold" style={styles.paymentReceiptTitle}>
                  Opening balance · not an itemized purchase
                </ThemedText>
                <ThemedText type="small" style={{ color: MUTED }}>
                  Responsible debtor
                </ThemedText>
                <ThemedText
                  type="smallBold"
                  style={styles.productName}
                  translate={false}>
                  {responsibleDebtor
                    ? `${responsibleDebtor.first_name} ${responsibleDebtor.last_name}`
                    : "Select a responsible debtor"}
                </ThemedText>
                {mode === "COMMON" ? (
                  <>
                    <ThemedText type="small" style={{ color: MUTED }}>
                      Group:{" "}
                      {groups.find((group) => group.id === groupId)?.group_name}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: MUTED }}>
                      Other participants (not liable):{" "}
                      {groupMembers
                        .filter(
                          (member) => member.id !== responsibleDebtorId,
                        )
                        .map((member) =>
                          `${member.first_name} ${member.last_name}`.trim(),
                        )
                        .join(", ") || "None"}
                    </ThemedText>
                  </>
                ) : null}
                <ThemedText type="small" style={{ color: MUTED }}>
                  Original date: {formatDate(obligationDate, language)}
                </ThemedText>
                {sourceReference.trim() ? (
                  <ThemedText type="small" style={{ color: MUTED }}>
                    Source/reference: {sourceReference.trim()}
                  </ThemedText>
                ) : null}
                {description.trim() ? (
                  <ThemedText type="small" style={{ color: MUTED }}>
                    Note: {description.trim()}
                  </ThemedText>
                ) : null}
                <View style={styles.paymentReceiptTotal}>
                  <ThemedText type="smallBold" style={{ color: INK }}>
                    Opening balance amount
                  </ThemedText>
                  <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                    {formatPesos(Math.round(Number(total) * 100))}
                  </ThemedText>
                </View>
                <Pressable
                  onPress={() => setReviewing(false)}
                  style={styles.reviewEditButton}>
                  <ThemedText type="linkPrimary">Edit details</ThemedText>
                </Pressable>
              </View>
            ) : (
              <>
            <Field label="Utang type">
              <View style={styles.typeRow}>
                {(["INDIVIDUAL", "COMMON"] as const).map((t) => (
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

            <Field label="Opening balance amount (PHP)">
              <TextInput
                style={inputStyle(theme)}
                value={total}
                onChangeText={setTotal}
                placeholder="0.00"
                placeholderTextColor={MUTED}
                keyboardType="decimal-pad"
              />
            </Field>

            {mode !== "COMMON" ? (
              <Field label="Responsible debtor">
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
                <ThemedText type="small" style={styles.allocationHint}>
                  Only the selected responsible debtor owes this balance.
                  Other group members are participants only.
                </ThemedText>
                <Field label="Responsible debtor">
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

            <Field label="Original date">
              <TextInput
                style={inputStyle(theme)}
                value={obligationDate}
                onChangeText={setObligationDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={MUTED}
                maxLength={10}
              />
            </Field>

            <Field label="Source / reference (optional)">
              <TextInput
                style={inputStyle(theme)}
                value={sourceReference}
                onChangeText={setSourceReference}
                placeholder="Receipt, invoice, or paper-ledger reference"
                placeholderTextColor={MUTED}
                maxLength={100}
              />
            </Field>

            <Field label="Note (optional)">
              <TextInput
                style={inputStyle(theme)}
                value={description}
                onChangeText={setDescription}
                placeholder="Short reason or context"
                placeholderTextColor={MUTED}
                maxLength={280}
              />
            </Field>
              </>
            )}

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
              onPress={reviewing ? handleSave : handleReview}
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
                  {reviewing ? "Confirm and save" : "Review balance"}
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
  customer,
  onClose,
  onPaid,
}: {
  visible: boolean;
  customer: Customer | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  const { language } = useAppLanguage();
  const theme = useTheme();
  const [amount, setAmount] = useState("");
  const [externalReference, setExternalReference] = useState("");
  const [remarks, setRemarks] = useState("");
  const [strategy, setStrategy] =
    useState<DebtPaymentStrategy>("OLDEST_FIRST");
  const [targetObligationId, setTargetObligationId] = useState<number | null>(
    null,
  );
  const [targetItemId, setTargetItemId] = useState<number | null>(null);
  const [ledger, setLedger] = useState<DebtCustomerLedger | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledgerReloadToken, setLedgerReloadToken] = useState(0);
  const [paymentReceipt, setPaymentReceipt] =
    useState<PaymentReceiptData | null>(null);
  const [exportingReceipt, setExportingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const customerId = customer?.id;

  useEffect(() => {
    if (!visible || customerId == null) return;
    let active = true;
    routes.debtLedger
      .getCustomerLedger(customerId)
      .then((result) => {
        if (!active) return;
        if (result.ok) setLedger(result.data);
        else setError(result.error);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : String(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [customerId, ledgerReloadToken, visible]);

  const [wasVisible, setWasVisible] = useState(false);
  if (visible && !wasVisible) {
    setWasVisible(true);
    setAmount("");
    setExternalReference("");
    setRemarks("");
    setStrategy("OLDEST_FIRST");
    setTargetObligationId(null);
    setTargetItemId(null);
    setError(null);
    setPaymentReceipt(null);
    setReceiptError(null);
  } else if (!visible && wasVisible) {
    setWasVisible(false);
  }

  const currentLedger =
    ledger?.customer_id === customer?.id ? ledger : null;
  const paymentAmountCentavos = Math.round(Number(amount) * 100);
  const allocationPreview = currentLedger
    ? getPaymentAllocationPreview(
        currentLedger,
        paymentAmountCentavos,
        strategy,
        targetObligationId,
        targetItemId,
      )
    : [];
  const quickAmountOptions = currentLedger
    ? getQuickPaymentAmounts(currentLedger.outstanding_centavos)
    : [];
  const canRecordPayment =
    currentLedger != null &&
    paymentAmountCentavos > 0 &&
    paymentAmountCentavos <= currentLedger.outstanding_centavos &&
    allocationPreview.reduce(
      (total, item) => total + item.appliedCentavos,
      0,
    ) === paymentAmountCentavos;

  async function handlePay() {
    setError(null);
    if (!customer || !currentLedger) return;
    const value = Math.round(Number(amount) * 100);
    if (isNaN(value) || value <= 0) return setError("Enter a valid amount");
    if (value > currentLedger.outstanding_centavos) {
      return setError("Payment exceeds the remaining balance");
    }
    if (strategy === "BY_DATE" && targetObligationId == null) {
      return setError("Choose the debt date to apply this payment to");
    }
    if (strategy === "BY_PRODUCT" && targetItemId == null) {
      return setError("Choose the product to pay first");
    }
    const preview = getPaymentAllocationPreview(
      currentLedger,
      value,
      strategy,
      targetObligationId,
      targetItemId,
    );
    if (
      preview.reduce((total, item) => total + item.appliedCentavos, 0) !==
      value
    ) {
      return setError("Unable to preview this payment allocation");
    }
    setSaving(true);
    try {
      const paymentDate = new Date().toISOString();
      const res = await routes.debtLedger.pay({
        customer_id: customer.id,
        amount_centavos: value,
        strategy,
        target_obligation_id:
          strategy === "BY_DATE" ? targetObligationId ?? undefined : undefined,
        target_item_id:
          strategy === "BY_PRODUCT" ? targetItemId ?? undefined : undefined,
        payment_date: paymentDate,
        external_reference: externalReference.trim() || null,
        remarks: remarks.trim() || null,
      });
      if (!res.ok) {
        setError(res.error);
        setSaving(false);
        return;
      }
      setPaymentReceipt({
        paymentId: res.data,
        paymentDate,
        amountCentavos: value,
        externalReference: externalReference.trim() || null,
        remarks: remarks.trim() || null,
        allocations: preview,
        remainingBalanceCentavos:
          currentLedger.outstanding_centavos - value,
      });
      setAmount("");
      setExternalReference("");
      setRemarks("");
      setLedgerReloadToken((token) => token + 1);
      onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function exportPaymentReceipt() {
    if (!customer || !paymentReceipt) return;
    setExportingReceipt(true);
    setReceiptError(null);
    try {
      const report = buildPaymentReceiptReport(
        customer,
        paymentReceipt,
        language,
      );
      await printAndSharePdf(
        report.html,
        report.height,
        "Share payment receipt",
      );
    } catch (caught) {
      setReceiptError(
        caught instanceof Error ? caught.message : String(caught),
      );
    } finally {
      setExportingReceipt(false);
    }
  }

  async function printPaymentReceipt() {
    if (!customer || !paymentReceipt) return;
    setExportingReceipt(true);
    setReceiptError(null);
    try {
      const report = buildPaymentReceiptReport(
        customer,
        paymentReceipt,
        language,
      );
      await printHtml(report.html);
    } catch (caught) {
      setReceiptError(
        caught instanceof Error ? caught.message : String(caught),
      );
    } finally {
      setExportingReceipt(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <ModalHeader
          title={`Debt history: ${customer?.first_name ?? "Customer"}`}
        />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.formContent}>
            {!currentLedger ? (
              <View style={styles.center}>
                <ActivityIndicator color={BRAND_PURPLE} />
                <ThemedText type="small" style={{ color: MUTED }}>
                  Loading debt history…
                </ThemedText>
              </View>
            ) : (
              <>
                <View style={styles.balanceCard}>
                  <ThemedText type="small" style={{ color: MUTED }}>
                    Account balance · all history
                  </ThemedText>
                  <ThemedText style={styles.balanceValue}>
                    {formatPesos(currentLedger.outstanding_centavos)}
                  </ThemedText>
                </View>

                {paymentReceipt ? (
                  <View style={styles.paymentReceiptCard}>
                    <ThemedText type="smallBold" style={styles.paymentReceiptTitle}>
                      Payment recorded
                    </ThemedText>
                    <ThemedText type="small" style={{ color: MUTED }}>
                      Receipt #{paymentReceipt.paymentId} ·{" "}
                      {formatDateTime(paymentReceipt.paymentDate, language)}
                    </ThemedText>
                    <View style={styles.paymentReceiptTotal}>
                      <ThemedText type="smallBold" style={{ color: INK }}>
                        Amount received
                      </ThemedText>
                      <ThemedText type="smallBold" style={{ color: GREEN }}>
                        {formatPesos(paymentReceipt.amountCentavos)}
                      </ThemedText>
                    </View>
                    {paymentReceipt.externalReference ? (
                      <ThemedText type="small" style={{ color: MUTED }}>
                        Reference: {paymentReceipt.externalReference}
                      </ThemedText>
                    ) : null}
                    {paymentReceipt.allocations.map((allocation) => (
                      <View key={allocation.itemId} style={styles.paymentPreviewRow}>
                        <View style={styles.flex}>
                          <ThemedText
                            type="smallBold"
                            style={styles.productName}
                            numberOfLines={1}
                            translate={false}>
                            {allocation.productName}
                          </ThemedText>
                          <ThemedText type="small" style={{ color: MUTED }}>
                            {allocation.referenceNumber} ·{" "}
                            {formatDate(allocation.obligationDate, language)}
                            {" · "}
                            {translateText("Left", language)}{" "}
                            {formatPesos(allocation.remainingCentavos)}
                          </ThemedText>
                        </View>
                        <ThemedText type="smallBold" style={{ color: INK }}>
                          {formatPesos(allocation.appliedCentavos)}
                        </ThemedText>
                      </View>
                    ))}
                    <View style={styles.paymentReceiptTotal}>
                      <ThemedText type="smallBold" style={{ color: INK }}>
                        Balance after payment
                      </ThemedText>
                      <ThemedText type="smallBold" style={{ color: INK }}>
                        {formatPesos(
                          paymentReceipt.remainingBalanceCentavos,
                        )}
                      </ThemedText>
                    </View>
                    {paymentReceipt.remarks ? (
                      <ThemedText type="small" style={{ color: MUTED }}>
                        Note: {paymentReceipt.remarks}
                      </ThemedText>
                    ) : null}
                    {receiptError ? (
                      <ThemedText type="small" style={styles.errorText}>
                        Receipt action failed: {receiptError}
                      </ThemedText>
                    ) : null}
                    <View style={styles.receiptActionRow}>
                      <Pressable
                        onPress={exportPaymentReceipt}
                        disabled={exportingReceipt}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.receiptExportButton,
                          pressed && !exportingReceipt && styles.pressed,
                        ]}>
                        {exportingReceipt ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <ThemedText
                            type="smallBold"
                            style={{ color: "#FFFFFF" }}>
                            Share PDF receipt
                          </ThemedText>
                        )}
                      </Pressable>
                      <Pressable
                        onPress={printPaymentReceipt}
                        disabled={exportingReceipt}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.receiptPrintButton,
                          pressed && !exportingReceipt && styles.pressed,
                        ]}>
                        <ThemedText
                          type="smallBold"
                          style={{ color: BRAND_PURPLE }}>
                          Print receipt
                        </ThemedText>
                      </Pressable>
                    </View>
                  </View>
                ) : currentLedger.outstanding_centavos > 0 ? (
                  <>
                    <Field label="Payment allocation">
                      <View style={styles.allocationModes}>
                        <PillButton
                          label="Oldest first"
                          active={strategy === "OLDEST_FIRST"}
                          onPress={() => setStrategy("OLDEST_FIRST")}
                        />
                        <PillButton
                          label="By date"
                          active={strategy === "BY_DATE"}
                          onPress={() => setStrategy("BY_DATE")}
                        />
                        <PillButton
                          label="By product"
                          active={strategy === "BY_PRODUCT"}
                          onPress={() => setStrategy("BY_PRODUCT")}
                        />
                      </View>
                    </Field>

                    {strategy === "BY_DATE" ? (
                      <Field label="Choose the debt date">
                        {currentLedger.obligations
                          .filter((obligation) => obligation.remaining_centavos > 0)
                          .map((obligation) => (
                            <Pressable
                              key={obligation.id}
                              onPress={() =>
                                setTargetObligationId(obligation.id)
                              }
                              style={[
                                styles.allocationOption,
                                targetObligationId === obligation.id &&
                                  styles.allocationOptionActive,
                              ]}>
                              <ThemedText
                                type="smallBold"
                                style={styles.productName}
                                translate={false}>
                                {formatDate(obligation.obligation_date, language)} ·{" "}
                                {obligation.reference_number}
                              </ThemedText>
                              <ThemedText
                                type="small"
                                style={{ color: MUTED }}>
                                Remaining{" "}
                                {formatPesos(obligation.remaining_centavos)}
                              </ThemedText>
                            </Pressable>
                          ))}
                      </Field>
                    ) : null}

                    {strategy === "BY_PRODUCT" ? (
                      <Field label="Choose a product to pay first">
                        {currentLedger.items
                          .filter((item) => item.remaining_centavos > 0)
                          .map((item) => {
                            const imageSource = resolveProductImageSource(
                              item.image_uri,
                            );

                            return (
                              <Pressable
                                key={item.id}
                                onPress={() => setTargetItemId(item.id)}
                                style={[
                                  styles.allocationOption,
                                  styles.productAllocationOption,
                                  targetItemId === item.id &&
                                    styles.allocationOptionActive,
                                ]}>
                                {imageSource ? (
                                  <Image
                                    source={imageSource}
                                    accessibilityLabel={`${item.product_name} image`}
                                    resizeMode="contain"
                                    style={styles.productAllocationImage}
                                  />
                                ) : (
                                  <View
                                    style={
                                      styles.productAllocationPlaceholder
                                    }>
                                  <ThemedText
                                    type="smallBold"
                                    style={styles.productAllocationPlaceholderText}>
                                    {item.product_name.slice(0, 1)}
                                  </ThemedText>
                                  </View>
                                )}
                                <View style={styles.productAllocationCopy}>
                                  <ThemedText
                                    type="smallBold"
                                    style={styles.productName}>
                                    {item.product_name} · {item.quantity}
                                  </ThemedText>
                                  <ThemedText
                                    type="small"
                                    style={{ color: MUTED }}>
                                    {formatDate(item.obligation_date, language)} ·{" "}
                                    {formatPesos(item.remaining_centavos)} left
                                  </ThemedText>
                                </View>
                              </Pressable>
                            );
                          })}
                      </Field>
                    ) : null}

                    {strategy !== "OLDEST_FIRST" ? (
                      <ThemedText type="small" style={styles.allocationHint}>
                        The selected date or product is paid first. Any
                        remaining payment goes to the oldest unpaid products.
                      </ThemedText>
                    ) : null}

                    <Field label="Amount received (PHP)">
                      <TextInput
                        style={inputStyle(theme)}
                        value={amount}
                        onChangeText={setAmount}
                        placeholder="0.00"
                        placeholderTextColor={MUTED}
                        keyboardType="decimal-pad"
                      />
                    </Field>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chipsRow}>
                      {quickAmountOptions.map((option) => (
                        <Pressable
                          key={option.label}
                          onPress={() =>
                            setAmount((option.amountCentavos / 100).toFixed(2))
                          }
                          accessibilityRole="button"
                          accessibilityState={{
                            selected:
                              paymentAmountCentavos ===
                              option.amountCentavos,
                          }}
                          style={[
                            styles.chip,
                            paymentAmountCentavos ===
                              option.amountCentavos && styles.chipActive,
                          ]}>
                          <ThemedText
                            type="small"
                            style={{
                              color:
                                paymentAmountCentavos ===
                                option.amountCentavos
                                  ? "#FFFFFF"
                                  : INK,
                              fontWeight: "600",
                            }}
                            translate={false}>
                            {translateText(option.label, language)}
                            {option.showAmount
                              ? ` · ${formatPesos(option.amountCentavos)}`
                              : ""}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </ScrollView>
                    {paymentAmountCentavos > 0 ? (
                      paymentAmountCentavos >
                      currentLedger.outstanding_centavos ? (
                        <ThemedText
                          type="small"
                          style={{ color: RED }}>
                          Payment exceeds the remaining balance.
                        </ThemedText>
                      ) : allocationPreview.length > 0 ? (
                        <View style={styles.paymentPreviewCard}>
                          <ThemedText
                            type="smallBold"
                            style={styles.paymentReceiptTitle}>
                            Allocation preview
                          </ThemedText>
                          {allocationPreview.map((allocation) => (
                            <View
                              key={allocation.itemId}
                              style={styles.paymentPreviewRow}>
                              <View style={styles.flex}>
                                <ThemedText
                                  type="smallBold"
                                  style={styles.productName}
                                  numberOfLines={1}
                                  translate={false}>
                                  {allocation.productName}
                                </ThemedText>
                                <ThemedText
                                  type="small"
                                  style={{ color: MUTED }}>
                                  {allocation.referenceNumber} ·{" "}
                                  {formatDate(
                                    allocation.obligationDate,
                                    language,
                                  )}
                                </ThemedText>
                              </View>
                              <View style={styles.paymentAllocationAmounts}>
                                <ThemedText
                                  type="smallBold"
                                  style={{ color: GREEN }}>
                                  -{formatPesos(allocation.appliedCentavos)}
                                </ThemedText>
                                <ThemedText
                                  type="small"
                                  style={{ color: MUTED }}>
                                  {translateText("Left", language)}{" "}
                                  {formatPesos(
                                    allocation.remainingCentavos,
                                  )}
                                </ThemedText>
                              </View>
                            </View>
                          ))}
                          <View style={styles.paymentReceiptTotal}>
                            <ThemedText
                              type="smallBold"
                              style={{ color: INK }}>
                              Balance after payment
                            </ThemedText>
                            <ThemedText
                              type="smallBold"
                              style={{ color: INK }}>
                              {formatPesos(
                                currentLedger.outstanding_centavos -
                                  paymentAmountCentavos,
                              )}
                            </ThemedText>
                          </View>
                        </View>
                      ) : (
                        <ThemedText
                          type="small"
                          style={{ color: MUTED }}>
                          Choose an allocation target to preview this payment.
                        </ThemedText>
                      )
                    ) : null}
                    <Field label="External reference (optional)">
                      <TextInput
                        style={inputStyle(theme)}
                        value={externalReference}
                        onChangeText={setExternalReference}
                        placeholder="Receipt or bank reference"
                        placeholderTextColor={MUTED}
                        maxLength={100}
                      />
                    </Field>
                    <Field label="Note / reason (optional)">
                      <TextInput
                        style={inputStyle(theme)}
                        value={remarks}
                        onChangeText={setRemarks}
                        placeholder="Short reason or context"
                        placeholderTextColor={MUTED}
                        maxLength={280}
                      />
                    </Field>
                  </>
                ) : (
                  <ThemedText type="small" style={{ color: MUTED }}>
                    This customer has no remaining balance.
                  </ThemedText>
                )}

                <ThemedText type="smallBold" style={styles.sectionTitle}>
                  Payment history
                </ThemedText>
                {currentLedger.payments.length === 0 ? (
                  <ThemedText type="small" style={{ color: MUTED }}>
                    No payments recorded yet.
                  </ThemedText>
                ) : (
                  currentLedger.payments.map((payment) => (
                    <View key={payment.id} style={styles.paymentHistoryRow}>
                      <View style={styles.rowMiddle}>
                        <ThemedText type="smallBold" style={styles.productName}>
                          {formatDate(payment.payment_date, language)}
                        </ThemedText>
                        {payment.external_reference ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Reference: {payment.external_reference}
                          </ThemedText>
                        ) : null}
                        {payment.remarks ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Note: {payment.remarks}
                          </ThemedText>
                        ) : null}
                        {payment.allocation_summary ? (
                          <ThemedText
                            type="small"
                            style={{ color: MUTED }}
                            translate={false}>
                            {payment.allocation_summary}
                          </ThemedText>
                        ) : !payment.remarks ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Payment received
                          </ThemedText>
                        ) : null}
                      </View>
                      <ThemedText type="smallBold" style={{ color: GREEN }}>
                        {formatPesos(payment.amount_centavos)}
                      </ThemedText>
                    </View>
                  ))
                )}
              </>
            )}
            {error ? (
              <ThemedText type="small" style={styles.errorText}>
                {error}
              </ThemedText>
            ) : null}
          </ScrollView>

          {paymentReceipt ? (
            <View style={styles.modalFooter}>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [
                  styles.footerButton,
                  { backgroundColor: BRAND_PURPLE },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Done
                </ThemedText>
              </Pressable>
            </View>
          ) : (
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
                disabled={
                  saving ||
                  !canRecordPayment ||
                  currentLedger?.outstanding_centavos === 0
                }
                style={({ pressed }) => [
                  styles.footerButton,
                  { backgroundColor: BRAND_PURPLE },
                  (pressed || saving) && styles.pressed,
                  !canRecordPayment && styles.disabledButton,
                ]}>
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                    Record payment
                  </ThemedText>
                )}
              </Pressable>
            </View>
          )}
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function DebtDetailsModal({
  visible,
  customer,
  onClose,
}: {
  visible: boolean;
  customer: Customer | null;
  onClose: () => void;
}) {
  const { language } = useAppLanguage();
  const theme = useTheme();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [ledger, setLedger] = useState<DebtCustomerLedger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedDate, setSelectedDate] = useState("all");
  const [reportRange, setReportRange] = useState<ReportRange>("ALL");
  const [reportDay, setReportDay] = useState(getTodayDateKey());
  const [reportStartDate, setReportStartDate] = useState("");
  const [reportEndDate, setReportEndDate] = useState("");
  const customerId = customer?.id;

  useEffect(() => {
    if (!visible || customerId == null) return;
    let active = true;

    routes.debtLedger
      .getCustomerLedger(customerId)
      .then((result) => {
        if (!active) return;
        if (result.ok) setLedger(result.data);
        else setError(result.error);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : String(caught));
        }
      });

    return () => {
      active = false;
    };
  }, [customerId, reloadToken, visible]);

  const currentLedger =
    ledger?.customer_id === customerId ? ledger : null;
  const dateOptions = currentLedger
    ? [
        ...new Set([
          ...currentLedger.obligations.map((obligation) =>
            getDateKey(obligation.obligation_date),
          ),
          ...currentLedger.payments.map((payment) =>
            getDateKey(payment.payment_date),
          ),
        ]),
      ].sort((first, second) => second.localeCompare(first))
    : [];
  const activeDate =
    selectedDate === "all" || !dateOptions.includes(selectedDate)
      ? "all"
      : selectedDate;
  const visibleObligations =
    activeDate === "all"
      ? (currentLedger?.obligations ?? [])
      : (currentLedger?.obligations.filter(
          (obligation) =>
            getDateKey(obligation.obligation_date) === activeDate,
        ) ?? []);
  const visiblePayments =
    activeDate === "all"
      ? (currentLedger?.payments ?? [])
      : (currentLedger?.payments.filter(
          (payment) => getDateKey(payment.payment_date) === activeDate,
        ) ?? []);

  async function exportReport() {
    if (!customer || !currentLedger) return;

    setExportError(null);
    let startDate: string | null = null;
    let endDate: string | null = null;
    if (reportRange === "DAY") {
      if (!isValidDateOnly(reportDay)) {
        setExportError("Enter a valid day using YYYY-MM-DD.");
        return;
      }
      startDate = reportDay;
      endDate = reportDay;
    } else if (reportRange === "CUSTOM") {
      if (!isValidDateOnly(reportStartDate) || !isValidDateOnly(reportEndDate)) {
        setExportError("Enter valid start and end dates using YYYY-MM-DD.");
        return;
      }
      if (reportStartDate > reportEndDate) {
        setExportError("The start date must be on or before the end date.");
        return;
      }
      startDate = reportStartDate;
      endDate = reportEndDate;
    }

    const rangeLabel =
      reportRange === "ALL"
        ? translateText("All history", language)
        : reportRange === "DAY"
          ? formatDate(reportDay, language)
          : `${formatDate(reportStartDate, language)} – ${formatDate(reportEndDate, language)}`;

    setExporting(true);
    try {
      const report = buildUtangReport(customer, currentLedger, language, {
        startDate,
        endDate,
        label: rangeLabel,
      });
      await printAndSharePdf(
        report.html,
        report.height,
        `${translateText("Export utang report", language)} · ${rangeLabel}`,
      );
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setExportError(
        /Cannot find native module 'Expo(?:Print|Sharing)'/.test(message)
          ? "PDF export needs a rebuilt app. Rebuild and reinstall the development app, then try again."
          : message,
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <ModalHeader
          title={`Utang details: ${customer?.first_name ?? "Customer"}`}
        />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          {currentLedger && dateOptions.length > 0 ? (
            <View style={styles.dayFilterHeader}>
              <ThemedText type="smallBold" style={styles.dayFilterTitle}>
                Activity shown · balance is for all history
              </ThemedText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: activeDate === "all" }}
                  onPress={() => setSelectedDate("all")}
                  style={[
                    styles.chip,
                    activeDate === "all" && styles.chipActive,
                  ]}>
                  <ThemedText
                    type="small"
                    style={{
                      color: activeDate === "all" ? "#FFFFFF" : INK,
                      fontWeight: activeDate === "all" ? "700" : "500",
                    }}>
                    All history
                  </ThemedText>
                </Pressable>
                {dateOptions.map((date) => {
                  const selected = activeDate === date;
                  return (
                    <Pressable
                      key={date}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setSelectedDate(date)}
                      style={[
                        styles.chip,
                        selected && styles.chipActive,
                      ]}>
                      <ThemedText
                        type="small"
                        style={{
                          color: selected ? "#FFFFFF" : INK,
                          fontWeight: selected ? "700" : "500",
                        }}>
                        {formatDate(date, language)}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          <ScrollView contentContainerStyle={styles.formContent}>
            {currentLedger ? (
              <>
                <View style={styles.reportRangeCard}>
                  <ThemedText type="smallBold" style={styles.sectionTitle}>
                    Report date range
                  </ThemedText>
                  <View style={styles.reportRangeOptions}>
                    {([
                      ["ALL", "All history"],
                      ["DAY", "Single day"],
                      ["CUSTOM", "Custom period"],
                    ] as const).map(([value, label]) => (
                      <PillButton
                        key={value}
                        label={label}
                        active={reportRange === value}
                        onPress={() => setReportRange(value)}
                      />
                    ))}
                  </View>
                  {reportRange === "DAY" ? (
                    <Field label="Report day (YYYY-MM-DD)">
                      <TextInput
                        style={inputStyle(theme)}
                        value={reportDay}
                        onChangeText={setReportDay}
                        placeholder="YYYY-MM-DD"
                        accessibilityLabel="Report day"
                        placeholderTextColor={MUTED}
                        maxLength={10}
                      />
                    </Field>
                  ) : reportRange === "CUSTOM" ? (
                    <View style={styles.reportDatesRow}>
                      <View style={styles.flex}>
                        <Field label="From (YYYY-MM-DD)">
                          <TextInput
                            style={inputStyle(theme)}
                            value={reportStartDate}
                            onChangeText={setReportStartDate}
                            placeholder="YYYY-MM-DD"
                            accessibilityLabel="Report start date"
                            placeholderTextColor={MUTED}
                            maxLength={10}
                          />
                        </Field>
                      </View>
                      <View style={styles.flex}>
                        <Field label="To (YYYY-MM-DD)">
                          <TextInput
                            style={inputStyle(theme)}
                            value={reportEndDate}
                            onChangeText={setReportEndDate}
                            placeholder="YYYY-MM-DD"
                            accessibilityLabel="Report end date"
                            placeholderTextColor={MUTED}
                            maxLength={10}
                          />
                        </Field>
                      </View>
                    </View>
                  ) : null}
                  <ThemedText type="small" style={{ color: MUTED }}>
                    The PDF includes obligations and payments in this range,
                    and labels the account balance separately.
                  </ThemedText>
                </View>
                <View style={styles.balanceCard}>
                  <ThemedText type="small" style={{ color: MUTED }}>
                    Account balance · all history
                  </ThemedText>
                  <ThemedText style={styles.balanceValue}>
                    {formatPesos(currentLedger.outstanding_centavos)}
                  </ThemedText>
                  {customer ? (
                    <>
                      <ThemedText type="small" style={{ color: MUTED }}>
                        Responsible debtor
                      </ThemedText>
                      <ThemedText
                        type="smallBold"
                        style={styles.productName}
                        translate={false}>
                        {customer.first_name} {customer.last_name}
                        {customer.contact_number
                          ? ` · ${customer.contact_number}`
                          : ""}
                      </ThemedText>
                    </>
                  ) : null}
                </View>

                <ThemedText type="smallBold" style={styles.sectionTitle}>
                  Utang records
                </ThemedText>
                {visibleObligations.length === 0 ? (
                  <ThemedText
                    type="small"
                    style={{ color: MUTED }}>
                    {activeDate === "all"
                      ? "No utang records found."
                      : "No utang records found for this day."}
                  </ThemedText>
                ) : (
                  visibleObligations.map((obligation) => {
                    const items = currentLedger.items.filter(
                      (item) => item.obligation_id === obligation.id,
                    );
                    const dueStatus = getObligationDueLabel(
                      obligation.due_date,
                      obligation.remaining_centavos,
                      language,
                    );
                    const responsibleName = customer
                      ? `${customer.first_name} ${customer.last_name}`.trim()
                      : "";
                    const otherParticipants = obligation.participants.filter(
                      (participant) => participant !== responsibleName,
                    );

                    return (
                      <View
                        key={obligation.id}
                        style={styles.debtDetailCard}>
                        <View style={styles.debtDetailHeader}>
                          <View style={styles.rowMiddle}>
                            <ThemedText
                              type="smallBold"
                              style={styles.productName}
                              translate={false}>
                              {obligation.reference_number}
                            </ThemedText>
                            <ThemedText
                              type="small"
                              style={{ color: MUTED }}>
                              {formatDate(obligation.obligation_date, language)} ·{" "}
                              {obligation.debt_type}
                            </ThemedText>
                            <ThemedText
                              type="small"
                              style={{ color: MUTED }}>
                              Responsible debtor: {customer?.first_name}{" "}
                              {customer?.last_name}
                            </ThemedText>
                          </View>
                          <ThemedText
                            type="smallBold"
                            style={styles.debtDetailTotal}>
                            {formatPesos(obligation.total_centavos)}
                          </ThemedText>
                        </View>
                        {obligation.description ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Note: {obligation.description}
                          </ThemedText>
                        ) : null}
                        {obligation.source_reference ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Source/reference: {obligation.source_reference}
                          </ThemedText>
                        ) : null}
                        {obligation.obligation_kind === "OPENING_BALANCE" ? (
                          <ThemedText
                            type="smallBold"
                            style={styles.openingBalanceLabel}>
                            Opening balance · not an itemized purchase
                          </ThemedText>
                        ) : null}
                        {dueStatus ? (
                          <ThemedText
                            type="smallBold"
                            style={{
                              color:
                                dueStatus.tone === "overdue"
                                  ? RED
                                  : dueStatus.tone === "soon"
                                    ? AMBER
                                    : MUTED,
                            }}>
                            {dueStatus.label}
                          </ThemedText>
                        ) : null}
                        {otherParticipants.length > 0 ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Other participants (not liable):{" "}
                            {otherParticipants.join(", ")}
                          </ThemedText>
                        ) : null}

                        {obligation.obligation_kind === "OPENING_BALANCE" ? (
                          <View style={styles.openingBalanceSummary}>
                            <ThemedText
                              type="smallBold"
                              style={{ color: BRAND_PURPLE }}>
                              Balance brought forward
                            </ThemedText>
                            <ThemedText
                              type="small"
                              style={{ color: MUTED }}>
                              {formatPesos(obligation.total_centavos)}
                            </ThemedText>
                          </View>
                        ) : items.map((item) => {
                          const imageSource = resolveProductImageSource(
                            item.image_uri,
                          );

                          return (
                            <View
                              key={item.id}
                              style={styles.debtDetailItem}>
                              {imageSource ? (
                                <Image
                                  source={imageSource}
                                  accessibilityLabel={`${item.product_name} image`}
                                  resizeMode="contain"
                                  style={styles.debtDetailImage}
                                />
                              ) : (
                                <View style={styles.debtDetailImageFallback}>
                                  <ThemedText
                                    type="smallBold"
                                    style={styles.productAllocationPlaceholderText}>
                                    {item.product_name.slice(0, 1)}
                                  </ThemedText>
                                </View>
                              )}
                              <View style={styles.debtDetailItemCopy}>
                                <ThemedText
                                  type="smallBold"
                                  style={styles.productName}
                                  translate={false}>
                                  {item.product_name}
                                </ThemedText>
                                <ThemedText
                                  type="small"
                                  style={{ color: MUTED }}>
                                  {item.quantity} ×{" "}
                                  {formatPesos(item.unit_price_centavos)}
                                </ThemedText>
                                <ThemedText
                                  type="small"
                                  style={{ color: MUTED }}>
                                  Paid {formatPesos(item.paid_centavos)} · Left{" "}
                                  {formatPesos(item.remaining_centavos)}
                                </ThemedText>
                              </View>
                              <ThemedText
                                type="smallBold"
                                style={styles.debtDetailTotal}>
                                {formatPesos(item.line_total_centavos)}
                              </ThemedText>
                            </View>
                          );
                        })}

                        <View style={styles.debtDetailBalance}>
                          <ThemedText
                            type="small"
                            style={{ color: MUTED }}>
                            Record balance
                          </ThemedText>
                          <ThemedText
                            type="smallBold"
                            style={styles.debtDetailTotal}>
                            {formatPesos(obligation.remaining_centavos)}
                          </ThemedText>
                        </View>
                      </View>
                    );
                  })
                )}

                <ThemedText type="smallBold" style={styles.sectionTitle}>
                  Payments
                </ThemedText>
                {visiblePayments.length === 0 ? (
                  <ThemedText type="small" style={{ color: MUTED }}>
                    {activeDate === "all"
                      ? "No payments recorded yet."
                      : "No payments recorded for this day."}
                  </ThemedText>
                ) : (
                  visiblePayments.map((payment) => (
                    <View key={payment.id} style={styles.paymentHistoryRow}>
                      <View style={styles.rowMiddle}>
                        <ThemedText type="smallBold" style={styles.productName}>
                          {formatDate(payment.payment_date, language)}
                        </ThemedText>
                        {payment.external_reference ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Reference: {payment.external_reference}
                          </ThemedText>
                        ) : null}
                        {payment.remarks ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Note: {payment.remarks}
                          </ThemedText>
                        ) : null}
                        {payment.allocation_summary ? (
                          <ThemedText
                            type="small"
                            style={{ color: MUTED }}
                            translate={false}>
                            {payment.allocation_summary}
                          </ThemedText>
                        ) : !payment.remarks ? (
                          <ThemedText type="small" style={{ color: MUTED }}>
                            Payment received
                          </ThemedText>
                        ) : null}
                      </View>
                      <ThemedText type="smallBold" style={{ color: GREEN }}>
                        {formatPesos(payment.amount_centavos)}
                      </ThemedText>
                    </View>
                  ))
                )}
              </>
            ) : error ? (
              <View style={styles.center}>
                <ThemedText type="small" style={styles.errorText}>
                  {error}
                </ThemedText>
                <Pressable
                  onPress={() => {
                    setError(null);
                    setReloadToken((token) => token + 1);
                  }}
                  style={styles.retryButton}>
                  <ThemedText type="linkPrimary">Retry</ThemedText>
                </Pressable>
              </View>
            ) : (
              <View style={styles.center}>
                <ActivityIndicator color={BRAND_PURPLE} />
                <ThemedText type="small" style={{ color: MUTED }}>
                  Loading utang details…
                </ThemedText>
              </View>
            )}
          </ScrollView>

          {exportError ? (
            <ThemedText
              type="small"
              style={[styles.errorText, styles.exportError]}>
              Could not export PDF: {exportError}
            </ThemedText>
          ) : null}
          <View style={styles.modalFooter}>
            <Pressable
              onPress={exportReport}
              disabled={!currentLedger || exporting}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerButtonOutline,
                (!currentLedger || exporting) && styles.disabledButton,
                pressed && !exporting && styles.pressed,
              ]}>
              {exporting ? (
                <ActivityIndicator color={BRAND_PURPLE} />
              ) : (
                <ThemedText
                  type="smallBold"
                  style={{ color: BRAND_PURPLE }}>
                  Export report PDF
                </ThemedText>
              )}
            </Pressable>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.footerButton,
                { backgroundColor: BRAND_PURPLE },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                Close details
              </ThemedText>
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function formatPesos(centavos: number): string {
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

function formatDate(value: string, language: "en" | "tl" = "en"): string {
  const dateKey = getDateKey(value);
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  const date = dateParts
    ? new Date(
        Number(dateParts[1]),
        Number(dateParts[2]) - 1,
        Number(dateParts[3]),
      )
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(language === "tl" ? "tl-PH" : "en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(value: string, language: "en" | "tl"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(language === "tl" ? "tl-PH" : "en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getDateKey(value: string): string {
  const dateParts = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  if (dateParts && !hasTimezone) return dateParts[1];

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return dateParts?.[1] ?? value;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function getQuickPaymentAmounts(outstandingCentavos: number) {
  const candidates = [
    {
      label: "Pay full balance",
      amountCentavos: outstandingCentavos,
      showAmount: true,
    },
    {
      label: "Half",
      amountCentavos: Math.round(outstandingCentavos / 2),
      showAmount: true,
    },
    ...[10000, 50000, 100000].map((amountCentavos) => ({
      label: formatPesos(amountCentavos),
      amountCentavos,
      showAmount: false,
    })),
  ];
  const seen = new Set<number>();
  return candidates.filter(({ amountCentavos }) => {
    if (
      amountCentavos <= 0 ||
      amountCentavos > outstandingCentavos ||
      seen.has(amountCentavos)
    ) {
      return false;
    }
    seen.add(amountCentavos);
    return true;
  });
}

function getPaymentAllocationPreview(
  ledger: DebtCustomerLedger,
  amountCentavos: number,
  strategy: DebtPaymentStrategy,
  targetObligationId: number | null,
  targetItemId: number | null,
): PaymentAllocationPreview[] {
  if (
    !Number.isInteger(amountCentavos) ||
    amountCentavos <= 0 ||
    amountCentavos > ledger.outstanding_centavos
  ) {
    return [];
  }

  const payableItems = ledger.items
    .filter((item) => item.remaining_centavos > 0)
    .sort(
      (first, second) =>
        first.obligation_date.localeCompare(second.obligation_date) ||
        first.obligation_id - second.obligation_id ||
        first.id - second.id,
    );
  let prioritizedItems: typeof payableItems = [];

  if (strategy === "BY_DATE") {
    if (targetObligationId == null) return [];
    prioritizedItems = payableItems.filter(
      (item) => item.obligation_id === targetObligationId,
    );
  } else if (strategy === "BY_PRODUCT") {
    if (targetItemId == null) return [];
    prioritizedItems = payableItems.filter((item) => item.id === targetItemId);
  }

  if (
    strategy !== "OLDEST_FIRST" &&
    prioritizedItems.length === 0
  ) {
    return [];
  }

  const priorityIds = new Set(prioritizedItems.map((item) => item.id));
  const orderedItems = [
    ...prioritizedItems,
    ...payableItems.filter((item) => !priorityIds.has(item.id)),
  ];
  let remainingPayment = amountCentavos;
  const preview: PaymentAllocationPreview[] = [];

  for (const item of orderedItems) {
    if (remainingPayment === 0) break;
    const appliedCentavos = Math.min(
      remainingPayment,
      item.remaining_centavos,
    );
    if (appliedCentavos === 0) continue;
    preview.push({
      itemId: item.id,
      productName: item.product_name,
      referenceNumber: item.reference_number,
      obligationDate: item.obligation_date,
      appliedCentavos,
      remainingCentavos: item.remaining_centavos - appliedCentavos,
    });
    remainingPayment -= appliedCentavos;
  }

  return remainingPayment === 0 ? preview : [];
}

function getObligationDueLabel(
  dueDate: string | null,
  remainingCentavos: number,
  language: "en" | "tl",
): { label: string; tone: "overdue" | "soon" | "normal" } | null {
  if (!dueDate) return null;

  const dateLabel = formatDate(dueDate, language);
  const duePrefix = translateText("Due:", language);
  const dueKey = getDateKey(dueDate);
  const today = new Date();
  const todayKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
  const dueTime = Date.parse(`${dueKey}T00:00:00Z`);
  const todayTime = Date.parse(`${todayKey}T00:00:00Z`);
  if (!Number.isFinite(dueTime) || !Number.isFinite(todayTime)) {
    return { label: `${duePrefix} ${dateLabel}`, tone: "normal" };
  }

  const daysUntilDue = Math.round((dueTime - todayTime) / 86400000);
  if (remainingCentavos <= 0) {
    return {
      label: `${duePrefix} ${dateLabel} · ${translateText("Paid", language)}`,
      tone: "normal",
    };
  }
  if (daysUntilDue < 0) {
    return {
      label: `${translateText("Overdue", language)} · ${duePrefix} ${dateLabel}`,
      tone: "overdue",
    };
  }
  if (daysUntilDue === 0) {
    return {
      label: `${translateText("Due today", language)} · ${dateLabel}`,
      tone: "soon",
    };
  }
  if (daysUntilDue <= 7) {
    return {
      label: `${translateText("Due soon", language)} · ${dateLabel}`,
      tone: "soon",
    };
  }
  return { label: `${duePrefix} ${dateLabel}`, tone: "normal" };
}

function loadPrintModule(): typeof import("expo-print") {
  if (
    Platform.OS !== "web" &&
    !requireOptionalNativeModule("ExpoPrint")
  ) {
    throw new Error(
      "Printing and PDF export need a rebuilt app. Rebuild and reinstall the development app, then try again.",
    );
  }

  // Keep native package evaluation behind the availability guard.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-print") as typeof import("expo-print");
}

async function printHtml(html: string) {
  const Print = loadPrintModule();
  await Print.printAsync({ html });
}

async function printAndSharePdf(
  html: string,
  height: number,
  dialogTitle: string,
) {
  if (
    Platform.OS !== "web" &&
    !requireOptionalNativeModule("ExpoSharing")
  ) {
    throw new Error(
      "Printing and PDF export need a rebuilt app. Rebuild and reinstall the development app, then try again.",
    );
  }
  const Print = loadPrintModule();
  const { uri } = await Print.printToFileAsync({
    html,
    width: 226,
    height,
  });

  if (Platform.OS === "web") return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Sharing = require("expo-sharing") as typeof import("expo-sharing");
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("File sharing is not available on this device.");
  }
  await Sharing.shareAsync(uri, {
    dialogTitle,
    mimeType: "application/pdf",
    UTI: ".pdf",
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildPaymentReceiptReport(
  customer: Customer,
  receipt: PaymentReceiptData,
  language: "en" | "tl",
): { html: string; height: number } {
  const t = (value: string) => escapeHtml(translateText(value, language));
  const allocations = receipt.allocations
    .map(
      (allocation) => `
        <div class="item">
          <div class="row"><strong>${escapeHtml(allocation.productName)}</strong><strong>${formatPesos(allocation.appliedCentavos)}</strong></div>
          <div class="muted">${escapeHtml(allocation.referenceNumber)} · ${escapeHtml(formatDate(allocation.obligationDate, language))}</div>
          <div class="muted">${t("Left")} ${formatPesos(allocation.remainingCentavos)}</div>
        </div>`,
    )
    .join("");
  const generatedAt = new Date().toLocaleString(
    language === "tl" ? "tl-PH" : "en-PH",
  );

  return {
    height: Math.max(600, (18 + receipt.allocations.length * 5) * 18),
    html: `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            @page { size: 80mm auto; margin: 0; }
            * { box-sizing: border-box; }
            body { width: 80mm; margin: 0; padding: 6mm 5mm; color: #17231d; font: 11px/1.45 "Courier New", monospace; }
            h1 { margin: 0; font-size: 15px; letter-spacing: 1px; text-align: center; }
            .center { text-align: center; }
            .muted { color: #58665f; font-size: 10px; overflow-wrap: anywhere; }
            .rule { margin: 10px 0; border-top: 1px dashed #58665f; }
            .row { display: flex; justify-content: space-between; gap: 8px; }
            .item { padding: 6px 0; border-bottom: 1px dashed #aab4ae; }
            .footer { margin-top: 16px; text-align: center; }
          </style>
        </head>
        <body>
          <h1>${t("PAYMENT RECEIPT")}</h1>
          <div class="center">${t("Customer payment")}</div>
          <div class="rule"></div>
          <div><strong>${escapeHtml(customer.first_name)} ${escapeHtml(customer.last_name)}</strong></div>
          ${customer.contact_number ? `<div class="muted">${t("Contact:")} ${escapeHtml(customer.contact_number)}</div>` : ""}
          <div class="muted">${t("Receipt")} #${receipt.paymentId}</div>
          <div class="muted">${t("Date:")} ${escapeHtml(formatDateTime(receipt.paymentDate, language))}</div>
          <div class="muted">${t("Generated:")} ${escapeHtml(generatedAt)}</div>
          ${receipt.externalReference ? `<div class="muted">${t("Reference:")} ${escapeHtml(receipt.externalReference)}</div>` : ""}
          <div class="rule"></div>
          <div class="row"><strong>${t("Amount received")}</strong><strong>${formatPesos(receipt.amountCentavos)}</strong></div>
          <div class="rule"></div>
          <strong>${t("Payment allocation")}</strong>
          ${allocations}
          ${receipt.remarks ? `<div class="item">${t("Note:")} ${escapeHtml(receipt.remarks)}</div>` : ""}
          <div class="rule"></div>
          <div class="row"><strong>${t("Balance after payment")}</strong><strong>${formatPesos(receipt.remainingBalanceCentavos)}</strong></div>
          <div class="footer">${t("Keep this receipt for your records.")}</div>
        </body>
      </html>`,
  };
}

function buildUtangReport(
  customer: Customer,
  ledger: DebtCustomerLedger,
  language: "en" | "tl",
  range: UtangReportRange,
): { html: string; height: number } {
  const t = (value: string) => escapeHtml(translateText(value, language));
  const wrappedLines = (value: string) => Math.max(1, Math.ceil(value.length / 30));
  const isInRange = (value: string) => {
    const date = getDateKey(value);
    return (
      (!range.startDate || date >= range.startDate) &&
      (!range.endDate || date <= range.endDate)
    );
  };
  const obligations = ledger.obligations.filter((item) =>
    isInRange(item.obligation_date),
  );
  const payments = ledger.payments.filter((item) => isInRange(item.payment_date));
  const totalOwed = obligations.reduce(
    (total, obligation) => total + obligation.total_centavos,
    0,
  );
  const totalPayments = payments.reduce(
    (total, payment) => total + payment.amount_centavos,
    0,
  );
  const openingBalance = range.startDate
    ? Math.max(
        0,
        ledger.obligations
          .filter(
            (obligation) =>
              getDateKey(obligation.obligation_date) < range.startDate!,
          )
          .reduce((sum, obligation) => sum + obligation.total_centavos, 0) -
          ledger.payments
            .filter(
              (payment) => getDateKey(payment.payment_date) < range.startDate!,
            )
            .reduce((sum, payment) => sum + payment.amount_centavos, 0),
      )
    : 0;
  const rangeEndBalance = Math.max(
    0,
    openingBalance + totalOwed - totalPayments,
  );
  const obligationHtml = obligations
    .map((obligation) => {
      const items = ledger.items.filter(
        (item) => item.obligation_id === obligation.id,
      );
      const responsibleName =
        `${customer.first_name} ${customer.last_name}`.trim();
      const otherParticipants = obligation.participants.filter(
        (participant) => participant !== responsibleName,
      );
      return `
        <section class="record">
          <div class="row"><strong>${escapeHtml(obligation.reference_number)}</strong><strong>${formatPesos(obligation.total_centavos)}</strong></div>
          <div class="muted">${escapeHtml(formatDate(obligation.obligation_date, language))} · ${escapeHtml(obligation.debt_type)}</div>
          <div class="muted">${t("Responsible debtor")}: ${escapeHtml(customer.first_name)} ${escapeHtml(customer.last_name)}</div>
          ${obligation.obligation_kind === "OPENING_BALANCE" ? `<div class="muted">${t("Opening balance · not an itemized purchase")}</div>` : ""}
          ${obligation.source_reference ? `<div class="muted">${t("Source/reference:")} ${escapeHtml(obligation.source_reference)}</div>` : ""}
          ${obligation.description ? `<div>${t("Note:")} ${escapeHtml(obligation.description)}</div>` : ""}
          ${obligation.due_date ? `<div class="muted">${t("Due:")} ${escapeHtml(formatDate(obligation.due_date, language))}</div>` : ""}
          ${otherParticipants.length ? `<div class="muted">${t("Other participants (not liable):")} ${escapeHtml(otherParticipants.join(", "))}</div>` : ""}
          ${obligation.obligation_kind !== "OPENING_BALANCE" ? items
            .map(
              (item) => `
                <div class="item">
                  <div class="row"><span>${escapeHtml(item.product_name)}</span><strong>${formatPesos(item.line_total_centavos)}</strong></div>
                  <div class="muted">${escapeHtml(String(item.quantity))} × ${formatPesos(item.unit_price_centavos)} · ${t("Paid to date")} ${formatPesos(item.paid_centavos)} · ${t("Balance now")} ${formatPesos(item.remaining_centavos)}</div>
                </div>`,
            )
            .join("") : ""}
          <div class="row total-row"><span>Record balance</span><strong>${formatPesos(obligation.remaining_centavos)}</strong></div>
        </section>`;
    })
    .join("");
  const paymentHtml = payments
    .map(
      (payment) => `
        <div class="payment">
          <div class="row"><span>${escapeHtml(formatDate(payment.payment_date, language))}</span><strong>${formatPesos(payment.amount_centavos)}</strong></div>
          ${payment.external_reference ? `<div class="muted">${t("Reference:")} ${escapeHtml(payment.external_reference)}</div>` : ""}
          ${payment.allocation_summary ? `<div class="muted">${escapeHtml(payment.allocation_summary)}</div>` : `<div class="muted">${t("Payment received")}</div>`}
          ${payment.remarks ? `<div class="muted">${t("Note:")} ${escapeHtml(payment.remarks)}</div>` : ""}
        </div>`,
    )
    .join("");
  const generatedAt = new Date().toLocaleString(
    language === "tl" ? "tl-PH" : "en-PH",
  );
  const lineEstimate =
    22 +
    obligations.reduce((count, obligation) => {
      const items = ledger.items.filter(
        (item) => item.obligation_id === obligation.id,
      );
      return (
        count +
        7 +
        (obligation.description
          ? wrappedLines(obligation.description)
          : 0) +
        (obligation.source_reference
          ? wrappedLines(obligation.source_reference)
          : 0) +
        Math.max(0, obligation.participants.length - 1) +
        (obligation.obligation_kind === "OPENING_BALANCE"
          ? 1
          : items.reduce(
          (itemCount, item) =>
            itemCount + 3 + wrappedLines(item.product_name),
          0,
          ))
      );
    }, 0) +
    payments.reduce(
      (count, payment) => count + 2 +
        (payment.external_reference
          ? wrappedLines(payment.external_reference)
          : 0) +
        (payment.allocation_summary
          ? wrappedLines(payment.allocation_summary)
          : 1) +
        (payment.remarks ? wrappedLines(payment.remarks) : 0),
      0,
    );

  return {
    height: Math.max(600, lineEstimate * 18),
    html: `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            @page { size: 80mm auto; margin: 0; }
            * { box-sizing: border-box; }
            body { width: 80mm; margin: 0; padding: 6mm 5mm; color: #17231d; font: 11px/1.45 "Courier New", monospace; }
            h1 { margin: 0; font-size: 15px; letter-spacing: 1px; text-align: center; }
            .center { text-align: center; }
            .muted { color: #58665f; font-size: 10px; overflow-wrap: anywhere; }
            .rule { margin: 10px 0; border-top: 1px dashed #58665f; }
            .row { display: flex; justify-content: space-between; gap: 8px; }
            .record, .payment { padding: 7px 0; border-bottom: 1px dashed #aab4ae; }
            .item { padding: 5px 0 0 8px; }
            .total-row { margin-top: 6px; }
            .summary { margin: 8px 0; }
            .footer { margin-top: 16px; text-align: center; }
          </style>
        </head>
        <body>
          <h1>${t("UTANG REPORT")}</h1>
          <div class="center">${t("CUSTOMER LEDGER")}</div>
          <div class="rule"></div>
          <div><strong>${t("Responsible debtor")}: ${escapeHtml(customer.first_name)} ${escapeHtml(customer.last_name)}</strong></div>
          ${customer.contact_number ? `<div class="muted">${t("Contact:")} ${escapeHtml(customer.contact_number)}</div>` : ""}
          <div class="muted">${t("Report range:")} ${escapeHtml(range.label)}</div>
          <div class="muted">${t("Generated:")} ${escapeHtml(generatedAt)}</div>
          <div class="rule"></div>
          <div class="summary">
            <div class="row"><span>${t("Opening balance at start")}</span><strong>${formatPesos(openingBalance)}</strong></div>
            <div class="row"><span>${t("Obligations in range")}</span><strong>${formatPesos(totalOwed)}</strong></div>
            <div class="row"><span>${t("Payments received in range")}</span><strong>${formatPesos(totalPayments)}</strong></div>
            <div class="row"><strong>${t("Outstanding at period end")}</strong><strong>${formatPesos(rangeEndBalance)}</strong></div>
            <div class="row"><strong>${t("Current outstanding · all history")}</strong><strong>${formatPesos(ledger.outstanding_centavos)}</strong></div>
          </div>
          <div class="rule"></div>
          <strong>${t("UTANG RECORDS")} (${obligations.length})</strong>
          ${obligationHtml || `<div class="muted">${t("No utang records.")}</div>`}
          <div class="rule"></div>
          <strong>${t("PAYMENTS")} (${payments.length})</strong>
          ${paymentHtml || `<div class="muted">${t("No payments recorded.")}</div>`}
          <div class="footer">${t("Keep this receipt for your records.")}</div>
        </body>
      </html>`,
  };
}

const styles = createAdaptiveStyles({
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

  customerHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.pale,
    overflow: "hidden",
  },
  customerHeroCopy: { flex: 1, gap: 4 },
  customerHeroKicker: {
    color: BRAND_PURPLE,
    fontSize: 9,
    letterSpacing: 0.8,
  },
  customerHeroTitle: { color: INK, fontSize: 18, lineHeight: 22 },
  customerHeroText: { color: MUTED, fontSize: 11, lineHeight: 15 },
  customerHeroStats: { flexDirection: "row", gap: 7, marginTop: 3 },
  customerHeroStat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: StoreColors.surface,
  },
  customerHeroStatValue: { color: BRAND_PURPLE, fontSize: 12 },
  customerHeroStatLabel: { color: MUTED, fontSize: 9 },
  customerHeroImage: { width: 94, height: 110 },

  searchWrap: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 },
  backupButton: {
    minHeight: 44,
    marginHorizontal: 16,
    marginBottom: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.surface,
  },
  backupDescription: {
    marginHorizontal: 20,
    marginBottom: 8,
    color: MUTED,
    textAlign: "center",
  },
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
  exportError: { marginHorizontal: 20, marginTop: 6 },
  disabledButton: { opacity: 0.6 },
  retryButton: { paddingVertical: 4 },
  sectionTitle: {
    color: INK,
    fontSize: 16,
    marginTop: 8,
    marginBottom: 2,
  },

  listContent: { paddingHorizontal: 12 },
  debtHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 2,
    marginTop: 10,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.pale,
    overflow: "hidden",
  },
  debtHeroCopy: { flex: 1, gap: 4 },
  debtHeroKicker: {
    color: BRAND_PURPLE,
    fontSize: 9,
    letterSpacing: 0.8,
  },
  debtHeroTitle: { color: INK, fontSize: 18, lineHeight: 22 },
  debtHeroText: { color: MUTED, fontSize: 11, lineHeight: 15 },
  debtHeroStats: { flexDirection: "row", gap: 6, marginTop: 3 },
  debtHeroStat: {
    flex: 1,
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: StoreColors.surface,
  },
  debtHeroStatValue: { color: BRAND_PURPLE, fontSize: 12 },
  debtHeroStatLabel: { color: MUTED, fontSize: 9 },
  debtHeroImage: { width: 88, height: 100 },
  debtActions: {
    gap: 9,
    paddingTop: 12,
    paddingBottom: 14,
  },
  debtActionPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: BRAND_PURPLE,
  },
  debtActionCopy: { flex: 1, gap: 3 },
  debtActionPrimaryHint: { color: "#F6EDE7", fontSize: 11 },
  debtActionArrow: {
    color: "#FFFFFF",
    fontSize: 24,
    lineHeight: 28,
  },
  debtActionSecondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  debtActionSecondaryArrow: {
    color: BRAND_PURPLE,
    fontSize: 24,
    lineHeight: 28,
  },
  filterLabel: {
    color: MUTED,
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 6,
  },
  sortRow: { gap: 2, marginBottom: 8 },
  debtEmptyCard: {
    alignItems: "center",
    gap: 6,
    marginHorizontal: 2,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  debtEmptyTitle: { color: INK, textAlign: "center" },
  debtEmptyText: { color: MUTED, textAlign: "center", lineHeight: 18 },
  emptyStateActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  emptyStateAction: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND_PURPLE,
    backgroundColor: BRAND_PURPLE,
  },
  emptyStateActionOutline: {
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  debtAccountCard: {
    gap: 12,
    marginHorizontal: 2,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  debtAccountSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  debtAccountCopy: { flex: 1, gap: 3 },
  debtAccountActions: { flexDirection: "row", gap: 8 },
  debtContactActions: { flexDirection: "row", gap: 8, marginTop: 2 },
  debtContactButton: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.pale,
  },
  debtAccountButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  debtAccountSecondaryButton: {
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  debtAccountPrimaryButton: {
    borderColor: BRAND_PURPLE,
    backgroundColor: BRAND_PURPLE,
  },
  loyaltyCard: {
    gap: 9,
    marginBottom: 14,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  loyaltyTitle: { color: INK, fontSize: 14 },
  loyaltySectionTitle: { color: BRAND_PURPLE, marginTop: 4 },
  loyaltyMuted: { color: MUTED, lineHeight: 17 },
  loyaltyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: StoreColors.line,
  },
  loyaltyName: { color: INK },
  loyaltyActions: { flexDirection: "row", gap: 5 },
  loyaltyAction: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: StoreColors.pale,
  },
  loyaltyActionText: { color: BRAND_PURPLE, fontSize: 10 },
  followUpCard: {
    gap: 7,
    marginBottom: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  followUpSummaryRow: { flexDirection: "row", gap: 8 },
  followUpSummaryItem: {
    flex: 1,
    minHeight: 62,
    justifyContent: "center",
    gap: 4,
    padding: 10,
    borderRadius: 12,
    backgroundColor: StoreColors.background,
  },
  followUpAmount: { color: INK, fontSize: 15 },
  amberText: { color: AMBER },
  overdueText: { color: RED },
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
  customerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 2,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: "#FFFFFF",
  },
  customerRowMain: {
    flex: 1,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  customerContactActions: { gap: 6 },
  customerContactButton: {
    minWidth: 68,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.surface,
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
  customerProfileImage: { width: 56, height: 56 },
  productAvatarText: { color: BRAND_PURPLE, fontWeight: "800" },
  productName: { color: INK, fontSize: 16 },
  chevron: { color: MUTED, fontSize: 24, lineHeight: 24 },
  stockPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: BRAND_LAVENDER,
  },
  detailsButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: GREEN_BG,
  },
  detailsButtonText: { color: BRAND_PURPLE },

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
  groupOwnershipNote: {
    color: BRAND_PURPLE,
    padding: 10,
    borderRadius: 10,
    backgroundColor: BRAND_LAVENDER,
  },
  groupCardMeta: { flex: 1, gap: 3 },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
  },
  duplicateWarning: {
    gap: 6,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.amber,
    backgroundColor: StoreColors.amberSoft,
  },
  duplicateWarningTitle: { color: StoreColors.amber },
  duplicateWarningText: { color: INK },
  duplicateMatch: { gap: 1 },
  chipsRow: { flexDirection: "row", gap: 8, paddingRight: 8 },
  memberOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  memberOptionActive: {
    borderColor: BRAND_PURPLE,
    backgroundColor: BRAND_LAVENDER,
  },
  memberOptionCopy: { flex: 1, gap: 3 },
  memberModalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: "rgba(23, 19, 16, 0.58)",
  },
  memberModalCard: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "90%",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
    overflow: "hidden",
    elevation: 12,
  },
  memberModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
  },
  memberModalHeading: { flex: 1, gap: 4 },
  memberModalTitle: { color: INK, fontSize: 19, lineHeight: 24 },
  memberModalClose: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    backgroundColor: StoreColors.pale,
  },
  memberModalCloseText: {
    color: BRAND_PURPLE,
    fontSize: 26,
    lineHeight: 30,
  },
  memberModalScroll: { flexShrink: 1 },
  memberModalList: {
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  memberSectionTitle: { color: INK, fontSize: 14 },
  memberModalActions: {
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  memberModalActionRow: { flexDirection: "row", gap: 10 },
  memberModalActionButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  memberModalEditButton: {
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  memberModalDeleteButton: {
    borderColor: RED_BG,
    backgroundColor: RED_BG,
  },
  memberOptionIndicator: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: StoreColors.outline,
  },
  memberOptionIndicatorActive: {
    borderColor: BRAND_PURPLE,
    backgroundColor: BRAND_PURPLE,
  },
  memberEmpty: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: StoreColors.pale,
    color: MUTED,
    textAlign: "center",
  },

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
  dayFilterHeader: {
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
    backgroundColor: SURFACE,
  },
  dayFilterTitle: { color: INK },
  customerProfilePreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.pale,
  },
  customerProfilePreviewAvatar: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: StoreColors.surface,
    overflow: "hidden",
  },
  customerProfilePreviewImage: { width: 64, height: 64 },
  customerProfilePreviewInitial: {
    color: BRAND_PURPLE,
    fontSize: 22,
    fontWeight: "800",
  },
  customerProfilePreviewCopy: { flex: 1, gap: 3 },
  customerProfilePreviewTitle: { color: INK },
  customerProfilePreviewSubtitle: { color: MUTED, fontSize: 12 },
  genderOptions: { flexDirection: "row", gap: 10 },
  genderOption: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  genderOptionActive: {
    borderColor: BRAND_PURPLE,
    backgroundColor: BRAND_LAVENDER,
  },
  genderOptionImage: { width: 52, height: 52 },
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
  allocationModes: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  allocationOption: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: "#FFFFFF",
    gap: 3,
  },
  debtDetailCard: {
    padding: 14,
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: "#FFFFFF",
  },
  reviewEditButton: {
    alignSelf: "flex-end",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  openingBalanceLabel: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    color: BRAND_PURPLE,
    backgroundColor: BRAND_LAVENDER,
  },
  openingBalanceSummary: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: BRAND_LAVENDER,
  },
  reportRangeCard: {
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  reportRangeOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  reportDatesRow: { flexDirection: "row", gap: 10 },
  debtDetailHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  debtDetailTotal: { color: BRAND_PURPLE },
  debtDetailItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: StoreColors.line,
  },
  debtDetailImage: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: StoreColors.surface,
  },
  debtDetailImageFallback: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: GREEN_BG,
  },
  debtDetailItemCopy: { flex: 1, gap: 2 },
  debtDetailBalance: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: StoreColors.line,
  },
  productAllocationOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  productAllocationImage: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: StoreColors.surface,
  },
  productAllocationPlaceholder: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: GREEN_BG,
  },
  productAllocationPlaceholderText: {
    color: BRAND_PURPLE,
    fontSize: 18,
  },
  productAllocationCopy: { flex: 1, gap: 3 },
  allocationOptionActive: {
    borderColor: BRAND_PURPLE,
    backgroundColor: BRAND_LAVENDER,
  },
  allocationHint: {
    color: GREEN,
    padding: 12,
    borderRadius: 14,
    backgroundColor: GREEN_BG,
  },
  paymentPreviewCard: {
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  paymentReceiptCard: {
    gap: 9,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.surface,
  },
  paymentReceiptTitle: { color: BRAND_PURPLE, fontSize: 14 },
  paymentPreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
  },
  paymentAllocationAmounts: { alignItems: "flex-end", gap: 2 },
  paymentReceiptTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: StoreColors.line,
  },
  receiptExportButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: BRAND_PURPLE,
  },
  receiptActionRow: { flexDirection: "row", gap: 8 },
  receiptPrintButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND_PURPLE,
    backgroundColor: StoreColors.surface,
  },
  paymentHistoryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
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