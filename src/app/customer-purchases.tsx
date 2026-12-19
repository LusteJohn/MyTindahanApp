import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, View } from "react-native";
import { router, useFocusEffect, usePathname } from "expo-router";
import { SymbolView } from "expo-symbols";
import { SafeAreaView } from "react-native-safe-area-context";
import { LocalizedPressable as Pressable } from "@/components/localized-controls";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
import {
  translateText,
  useAppLanguage,
} from "@/components/app-language-provider";
import { StoreHeader } from "@/components/store-header";
import { ThemedText } from "@/components/themed-text";
import {
  createAdaptiveStyles,
  MaxContentWidth,
  StoreColors,
} from "@/constants/theme";
import { routes } from "@backend/routes";
import type { Customer } from "@backend/models/Customer";
import type { Sale } from "@backend/models/Sale";
import type { SaleItem } from "@backend/models/SaleItem";

type PurchaseRecord = {
  sale: Sale;
  items: SaleItem[];
};

export default function CustomerPurchasesScreen() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    setWarning(null);
    try {
      const [customerResult, saleResult, itemResult] = await Promise.all([
        routes.customers.list(),
        routes.sales.list(),
        routes.saleItems.list(),
      ]);
      if (!saleResult.ok) throw new Error(saleResult.error);
      if (!itemResult.ok) throw new Error(itemResult.error);
      setSales(saleResult.data);
      setSaleItems(itemResult.data);
      if (customerResult.ok) {
        setCustomers(customerResult.data);
      } else {
        setCustomers([]);
        setWarning(customerResult.error);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const records = useMemo<PurchaseRecord[]>(() => {
    const itemsBySaleId = new Map<number, SaleItem[]>();
    for (const item of saleItems) {
      const saleItemsForSale = itemsBySaleId.get(item.sale_id) ?? [];
      saleItemsForSale.push(item);
      itemsBySaleId.set(item.sale_id, saleItemsForSale);
    }
    return sales
      .slice()
      .sort((left, right) =>
        right.transaction_date.localeCompare(left.transaction_date),
      )
      .map((sale) => ({
        sale,
        items: itemsBySaleId.get(sale.id) ?? [],
      }));
  }, [saleItems, sales]);

  const selectedCustomer = customers.find(
    (customer) => customer.id === selectedCustomerId,
  );
  const customerSummaries = useMemo(() => {
    const purchaseTotals = new Map<number, { count: number; total: number }>();
    for (const { sale } of records) {
      if (sale.customer_id == null) continue;
      const current = purchaseTotals.get(sale.customer_id) ?? {
        count: 0,
        total: 0,
      };
      current.count += 1;
      current.total += sale.total_amount;
      purchaseTotals.set(sale.customer_id, current);
    }

    const query = customerSearch.trim().toLocaleLowerCase();
    return customers
      .filter((customer) => {
        const searchable =
          `${customer.first_name} ${customer.last_name} ${customer.customer_code} ${customer.contact_number ?? ""}`.toLocaleLowerCase();
        return !query || searchable.includes(query);
      })
      .map((customer) => ({
        customer,
        purchaseCount: purchaseTotals.get(customer.id)?.count ?? 0,
        total: purchaseTotals.get(customer.id)?.total ?? 0,
      }));
  }, [customerSearch, customers, records]);

  const selectedCustomerAllRecords = useMemo(
    () =>
      records.filter(
        ({ sale }) => sale.customer_id === selectedCustomerId,
      ),
    [records, selectedCustomerId],
  );
  const selectedCustomerRecords = useMemo(() => {
    const query = purchaseSearch.trim().toLocaleLowerCase();
    return selectedCustomerAllRecords.filter(({ sale, items }) => {
      if (!query) return true;
      return [sale.transaction_number, ...items.map((item) => item.product_name)]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query);
    });
  }, [purchaseSearch, selectedCustomerAllRecords]);

  return (
    <View style={styles.screen}>
      <StoreHeader
        title="Customer purchases"
        subtitle={
          selectedCustomer
            ? `Purchase history for ${selectedCustomer.first_name} ${selectedCustomer.last_name}.`
            : "Select a customer to view their purchases and totals."
        }
        count={
          selectedCustomer
            ? selectedCustomerRecords.length
            : customerSummaries.length
        }
        compact
        eyebrow="MYTINDahan · SALES HISTORY"
      />
      <View style={styles.content}>
        <TextInput
          style={styles.search}
          value={selectedCustomer ? purchaseSearch : customerSearch}
          onChangeText={
            selectedCustomer ? setPurchaseSearch : setCustomerSearch
          }
          placeholder={
            selectedCustomer
              ? "Search products or sale number"
              : "Search customers by name, code, or phone"
          }
          accessibilityLabel={
            selectedCustomer
              ? "Search products or sale number"
              : "Search customers by name, code, or phone"
          }
          placeholderTextColor={StoreColors.muted}
          returnKeyType="search"
        />
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={StoreColors.primary} />
            <ThemedText type="small" style={styles.muted}>
              Loading purchases…
            </ThemedText>
          </View>
        ) : error ? (
          <View style={styles.center}>
            <ThemedText type="small" style={styles.error}>
              {error}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => void load()}
              style={styles.retry}>
              <ThemedText type="smallBold" style={styles.retryText}>
                Retry
              </ThemedText>
            </Pressable>
          </View>
        ) : (
          <>
            {warning ? (
              <ThemedText type="small" style={styles.warning}>
                Customer names could not be loaded: {warning}
              </ThemedText>
            ) : null}
            {selectedCustomer ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSelectedCustomerId(null);
                    setPurchaseSearch("");
                  }}
                  style={styles.backButton}>
                  <ThemedText type="smallBold" style={styles.retryText}>
                    ‹  All customers
                  </ThemedText>
                </Pressable>
                <View style={styles.customerDetails}>
                  <ThemedText
                    type="smallBold"
                    style={styles.customerName}
                    translate={false}>
                    {selectedCustomer.first_name} {selectedCustomer.last_name}
                  </ThemedText>
                  <ThemedText type="small" style={styles.muted} translate={false}>
                    {selectedCustomer.customer_code}
                    {selectedCustomer.contact_number
                      ? ` · ${selectedCustomer.contact_number}`
                      : ""}
                  </ThemedText>
                  <ThemedText type="smallBold" style={styles.customerTotals}>
                    {selectedCustomerAllRecords.length} purchases ·{" "}
                    {formatPeso(
                      selectedCustomerAllRecords.reduce(
                        (total, { sale }) => total + sale.total_amount,
                        0,
                      ),
                    )}
                  </ThemedText>
                </View>
                <FlatList
                  data={selectedCustomerRecords}
                  keyExtractor={({ sale }) => String(sale.id)}
                  contentContainerStyle={styles.list}
                  refreshing={refreshing}
                  onRefresh={() => void load(true)}
                  ListEmptyComponent={
                    <View style={styles.empty}>
                      <ThemedText type="smallBold" style={styles.title}>
                        {sales.some(
                          (sale) => sale.customer_id === selectedCustomerId,
                        )
                          ? "No purchases match your search."
                          : "No purchases recorded yet."}
                      </ThemedText>
                      <ThemedText type="small" style={styles.muted}>
                        {sales.some(
                          (sale) => sale.customer_id === selectedCustomerId,
                        )
                          ? "Try another product or sale number."
                          : "Purchases recorded for this customer will appear here."}
                      </ThemedText>
                    </View>
                  }
                  renderItem={({ item: { sale, items } }) => (
                    <PurchaseCard sale={sale} items={items} />
                  )}
                />
              </>
            ) : (
              <FlatList
                data={customerSummaries}
                keyExtractor={({ customer }) => String(customer.id)}
                contentContainerStyle={styles.list}
                refreshing={refreshing}
                onRefresh={() => void load(true)}
                ListEmptyComponent={
                  <View style={styles.empty}>
                    <ThemedText type="smallBold" style={styles.title}>
                      {customers.length === 0
                        ? "No customers available."
                        : "No customers match your search."}
                    </ThemedText>
                    <ThemedText type="small" style={styles.muted}>
                      {customers.length === 0
                        ? "Add a customer before viewing customer purchases."
                        : "Try another customer name, code, or phone number."}
                    </ThemedText>
                  </View>
                }
                renderItem={({ item }) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`View purchases for ${item.customer.first_name} ${item.customer.last_name}`}
                    onPress={() => {
                      setSelectedCustomerId(item.customer.id);
                      setPurchaseSearch("");
                    }}
                    style={styles.customerCard}>
                    <View style={styles.customerCopy}>
                      <ThemedText
                        type="smallBold"
                        style={styles.title}
                        translate={false}>
                        {item.customer.first_name} {item.customer.last_name}
                      </ThemedText>
                      <ThemedText
                        type="small"
                        style={styles.muted}
                        translate={false}>
                        {item.customer.customer_code}
                        {item.customer.contact_number
                          ? ` · ${item.customer.contact_number}`
                          : ""}
                      </ThemedText>
                    </View>
                    <View style={styles.customerSummary}>
                      <ThemedText type="smallBold" style={styles.customerTotals}>
                        {item.purchaseCount > 0
                          ? `${item.purchaseCount} purchases`
                          : "No purchases yet"}
                      </ThemedText>
                      <ThemedText type="small" style={styles.muted}>
                        {formatPeso(item.total)}  ›
                      </ThemedText>
                    </View>
                  </Pressable>
                )}
              />
            )}
          </>
        )}
      </View>
      <CustomerPurchasesMenuBar />
    </View>
  );
}

const MENU_ITEMS = [
  {
    label: "Home",
    route: "/home",
    icon: { ios: "house.fill", android: "home", web: "home" },
  },
  {
    label: "Products",
    route: "/products",
    icon: {
      ios: "shippingbox.fill",
      android: "inventory_2",
      web: "inventory_2",
    },
  },
  {
    label: "Customers",
    route: "/customers",
    icon: { ios: "person.2.fill", android: "group", web: "group" },
  },
  {
    label: "Utang",
    route: "/utang",
    icon: {
      ios: "creditcard.fill",
      android: "receipt_long",
      web: "receipt_long",
    },
  },
  {
    label: "Buy",
    route: "/buy",
    icon: { ios: "cart.fill", android: "shopping_cart", web: "shopping_cart" },
  },
  {
    label: "Explore",
    route: "/explore",
    icon: { ios: "safari.fill", android: "explore", web: "explore" },
  },
] as const;

function CustomerPurchasesMenuBar() {
  const pathname = usePathname();
  const { language } = useAppLanguage();

  return (
    <SafeAreaView edges={["bottom"]} style={styles.menuSafeArea}>
      <View style={styles.menuBar}>
        {MENU_ITEMS.map((item) => {
          const selected =
            pathname === item.route ||
            (pathname === "/customer-purchases" && item.label === "Explore");
          const color = selected ? StoreColors.primary : StoreColors.muted;
          return (
            <Pressable
              key={item.label}
              accessibilityRole="tab"
              accessibilityLabel={translateText(item.label, language)}
              accessibilityState={{ selected }}
              onPress={() => router.push(item.route)}
              style={({ pressed }) => [
                styles.menuItem,
                selected && styles.menuItemSelected,
                pressed && styles.menuItemPressed,
              ]}>
              <SymbolView name={item.icon} size={20} tintColor={color} />
              <ThemedText
                type="small"
                numberOfLines={1}
                style={[
                  styles.menuLabel,
                  { color, fontWeight: selected ? "700" : "600" },
                ]}>
                {item.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function PurchaseCard({ sale, items }: { sale: Sale; items: SaleItem[] }) {
  return (
    <View style={styles.record}>
      <View style={styles.recordHeader}>
        <View style={styles.recordCopy}>
          <ThemedText
            type="smallBold"
            style={styles.title}
            translate={false}>
            {sale.transaction_number}
          </ThemedText>
          <ThemedText type="small" style={styles.muted} translate={false}>
            {sale.transaction_date.slice(0, 10)}
          </ThemedText>
        </View>
        <ThemedText type="smallBold" style={styles.amount}>
          {formatPeso(sale.total_amount)}
        </ThemedText>
      </View>
      {items.map((item) => (
        <View key={item.id} style={styles.itemRow}>
          <ThemedText
            type="small"
            style={styles.itemName}
            translate={false}>
            {item.product_name} × {formatQuantity(item.quantity)}
          </ThemedText>
          <ThemedText type="small" style={styles.muted}>
            {formatPeso(item.subtotal)}
          </ThemedText>
        </View>
      ))}
      {sale.discount > 0 ? (
        <ThemedText type="small" style={styles.muted}>
          Discount: −{formatPeso(sale.discount)}
        </ThemedText>
      ) : null}
      <ThemedText type="small" style={styles.status}>
        {sale.sale_type} · {sale.payment_status}
      </ThemedText>
    </View>
  );
}

function formatPeso(value: number): string {
  return `₱${value.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatQuantity(value: number): string {
  return value.toLocaleString("en-PH", { maximumFractionDigits: 3 });
}

const styles = createAdaptiveStyles({
  screen: {
    flex: 1,
    backgroundColor: StoreColors.background,
  },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: 16,
  },
  menuSafeArea: {
    backgroundColor: StoreColors.background,
  },
  menuBar: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  menuItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 2,
    borderRadius: 16,
  },
  menuItemSelected: {
    backgroundColor: StoreColors.goldSoft,
  },
  menuItemPressed: {
    opacity: 0.7,
  },
  menuLabel: {
    fontSize: 10,
  },
  search: {
    minHeight: 48,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
    color: StoreColors.ink,
    fontSize: 16,
  },
  list: {
    flexGrow: 1,
    gap: 10,
    paddingBottom: 24,
  },
  customerCard: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  customerCopy: {
    flex: 1,
    gap: 3,
  },
  customerSummary: {
    alignItems: "flex-end",
    gap: 3,
  },
  customerDetails: {
    gap: 4,
    marginBottom: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  customerName: {
    color: StoreColors.ink,
    fontSize: 18,
  },
  customerTotals: {
    color: StoreColors.primary,
  },
  record: {
    gap: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  recordHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  recordCopy: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: StoreColors.ink,
  },
  muted: {
    color: StoreColors.muted,
  },
  amount: {
    color: StoreColors.primary,
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
  },
  itemName: {
    flex: 1,
    color: StoreColors.ink,
  },
  status: {
    color: StoreColors.primary,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
  },
  error: {
    color: StoreColors.red,
    textAlign: "center",
  },
  warning: {
    color: StoreColors.amber,
    paddingVertical: 6,
  },
  retry: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  retryText: {
    color: StoreColors.primary,
  },
  empty: {
    alignItems: "center",
    gap: 6,
    padding: 28,
  },
  backButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
});
