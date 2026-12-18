import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  LocalizedPressable as Pressable,
} from "@/components/localized-controls";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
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
  customer: Customer | undefined;
  items: SaleItem[];
};

export default function CustomerPurchasesScreen() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [search, setSearch] = useState("");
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
    const customerById = new Map(customers.map((customer) => [customer.id, customer]));
    const itemsBySaleId = new Map<number, SaleItem[]>();
    for (const item of saleItems) {
      const saleItemsForSale = itemsBySaleId.get(item.sale_id) ?? [];
      saleItemsForSale.push(item);
      itemsBySaleId.set(item.sale_id, saleItemsForSale);
    }
    const query = search.trim().toLocaleLowerCase();
    return sales
      .map((sale) => ({
        sale,
        customer:
          sale.customer_id == null
            ? undefined
            : customerById.get(sale.customer_id),
        items: itemsBySaleId.get(sale.id) ?? [],
      }))
      .filter(({ sale, customer, items }) => {
        if (!query) return true;
        const searchable = [
          sale.transaction_number,
          customer?.first_name,
          customer?.last_name,
          customer?.customer_code,
          customer?.contact_number,
          ...items.map((item) => item.product_name),
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase();
        return searchable.includes(query);
      });
  }, [customers, saleItems, sales, search]);

  return (
    <View style={styles.screen}>
      <StoreHeader
        title="Customer purchases"
        subtitle="Review each customer’s purchases, items, and totals."
        count={records.length}
        compact
        eyebrow="MYTINDahan · SALES HISTORY"
      />
      <View style={styles.content}>
        <TextInput
          style={styles.search}
          value={search}
          onChangeText={setSearch}
          placeholder="Search customer, product, or sale number"
          accessibilityLabel="Search customer, product, or sale number"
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
            <FlatList
              data={records}
              keyExtractor={({ sale }) => String(sale.id)}
              contentContainerStyle={styles.list}
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <ThemedText type="smallBold" style={styles.title}>
                    {sales.length === 0
                      ? "No purchases recorded yet."
                      : "No purchases match your search."}
                  </ThemedText>
                  <ThemedText type="small" style={styles.muted}>
                    {sales.length === 0
                      ? "Customer purchases recorded in Buy will appear here."
                      : "Try another customer, product, or sale number."}
                  </ThemedText>
                </View>
              }
              renderItem={({ item: { sale, customer, items } }) => (
                <View style={styles.record}>
                  <View style={styles.recordHeader}>
                    <View style={styles.recordCopy}>
                      <ThemedText
                        type="smallBold"
                        style={styles.title}
                        translate={false}>
                        {customer
                          ? `${customer.first_name} ${customer.last_name}`
                          : sale.customer_id != null
                            ? `Customer #${sale.customer_id}`
                            : "Walk-in customer"}
                      </ThemedText>
                      <ThemedText
                        type="small"
                        style={styles.muted}
                        translate={false}>
                        {sale.transaction_number} ·{" "}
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
              )}
              ListFooterComponent={
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.back()}
                  style={styles.backButton}>
                  <ThemedText type="smallBold" style={styles.retryText}>
                    Back to Explore
                  </ThemedText>
                </Pressable>
              }
            />
          </>
        )}
      </View>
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
