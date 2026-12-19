import { useCallback, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  LocalizedImage as Image,
  LocalizedPressable as Pressable,
} from "@/components/localized-controls";
import {
  translateText,
  useAppLanguage,
} from "@/components/app-language-provider";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "@/hooks/use-color-scheme";

import { ThemedText } from "@/components/themed-text";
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
import { StoreHeader } from "@/components/store-header";
import { ProfitExpensesPanel } from "@/components/profit-expenses-panel";
import { getStorePluginEnabled } from "@/constants/store-plugins";
import type { Inventory } from "@backend/models/Inventory";
import type { Product } from "@backend/models/Product";
import type { Sale } from "@backend/models/Sale";
import type { SaleItem } from "@backend/models/SaleItem";
import type { DebtAccountSummary } from "@backend/models/DebtLedger";
import { routes } from "@backend/routes";

/**
 * Home dashboard.
 *
 * Card-based overview of inventory health, recorded sales trends, and restocking.
 *
 * UI follows the fresh mint-and-cream grocery style used throughout the app.
 */

let BRAND_PURPLE = StoreColors.primary;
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

subscribeToTheme(() => {
  BRAND_PURPLE = StoreColors.primary;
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

export default function HomeScreen() {
  const { language } = useAppLanguage();
  useColorScheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [debtAccounts, setDebtAccounts] = useState<DebtAccountSummary[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [profitExpensesEnabled, setProfitExpensesEnabled] = useState(false);
  const [pluginSettingError, setPluginSettingError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setProfitExpensesEnabled(await getStorePluginEnabled("profit-expenses"));
      setPluginSettingError(null);
    } catch (caught) {
      setProfitExpensesEnabled(false);
      setPluginSettingError(caught instanceof Error ? caught.message : String(caught));
    }
    try {
      const [
        productRes,
        inventoryRes,
        debtRes,
        salesRes,
        saleItemsRes,
      ] = await Promise.all([
        routes.products.list(),
        routes.inventory.list(),
        routes.debtLedger.listAccounts(),
        routes.sales.list(),
        routes.saleItems.list(),
      ]);
      if (productRes.ok) setProducts(productRes.data);
      else setError(productRes.error);
      if (inventoryRes.ok) setInventory(inventoryRes.data);
      if (debtRes.ok) setDebtAccounts(debtRes.data);
      else setError(debtRes.error);
      if (salesRes.ok) setSales(salesRes.data);
      else setError(salesRes.error);
      if (saleItemsRes.ok) setSaleItems(saleItemsRes.data);
      else setError(saleItemsRes.error);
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

  function reload() {
    setRefreshing(true);
    load();
  }

  // Join inventory onto products by product_id.
  const stockByProduct = new Map<number, Inventory>();
  for (const inv of inventory) stockByProduct.set(inv.product_id, inv);

  let lowStock = 0;
  let outOfStock = 0;
  let inventoryValue = 0;
  const outstandingDebtCentavos = debtAccounts.reduce(
    (total, account) => total + account.outstanding_centavos,
    0,
  );
  const { weeklySales, popularProducts } = buildWeeklySalesReport(
    sales,
    saleItems,
    new Date(),
    language,
  );
  const maxWeeklySales = Math.max(
    0,
    ...weeklySales.map((entry) => entry.sales),
  );
  const maxProductUnits = Math.max(
    0,
    ...popularProducts.map((entry) => entry.units),
  );

  const restock: { product: Product; quantity: number; reorder: number }[] = [];

  for (const product of products) {
    const inv = stockByProduct.get(product.id);
    const quantity = inv?.quantity ?? 0;
    const reorder = inv?.reorder_level ?? 0;

    inventoryValue += quantity * product.cost_price;

    if (quantity <= 0) {
      outOfStock += 1;
      restock.push({ product, quantity, reorder });
    } else if (quantity <= reorder) {
      lowStock += 1;
      restock.push({ product, quantity, reorder });
    }
  }

  return (
    <View style={styles.container}>
      <StoreHeader
        title="Your store at a glance"
        subtitle="Fresh shelves, happy neighbors."
        count={products.length}
        eyebrow="MyTindahan · DASHBOARD"
      />

      <View style={styles.body}>
        {loading ? (
          <StoreSkeleton variant="dashboard" />
        ) : error ? (
          <View style={styles.center}>
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
            <Pressable onPress={load} style={styles.retryButton}>
              <ThemedText type="linkPrimary">Retry</ThemedText>
            </Pressable>
          </View>
        ) : (
          <ScrollView
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={reload}
                tintColor={BRAND_PURPLE}
              />
            }
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}>
            <View style={styles.hero}>
              <Image
                source={require("@/assets/images/home_image.jpeg")}
                style={styles.heroImage}
                resizeMode="cover"
                accessibilityLabel={translateText(
                  "Illustration of a neighborhood sari-sari store",
                  language,
                )}
              />
            </View>

            {/* Summary cards */}
            <View style={styles.cardGrid}>
              <StatCard
                label="Products"
                value={products.length}
                tint={BRAND_PURPLE}
                bg={BRAND_LAVENDER}
              />
              <StatCard
                label="Low stock"
                value={lowStock}
                tint={AMBER}
                bg={AMBER_BG}
              />
              <StatCard
                label="Out of stock"
                value={outOfStock}
                tint={RED}
                bg={RED_BG}
              />
              <StatCard
                label="Stock value"
                value={`₱${inventoryValue.toFixed(0)}`}
                tint={GREEN}
                bg={GREEN_BG}
                small
              />
              <StatCard
                label="Customer debt"
                value={`₱${(outstandingDebtCentavos / 100).toFixed(2)}`}
                tint={AMBER}
                bg={AMBER_BG}
                small
              />
            </View>

            <ThemedText type="smallBold" style={styles.sectionTitle}>
              Store trends
            </ThemedText>
            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <View style={styles.chartHeading}>
                  <ThemedText type="smallBold" style={styles.chartTitle}>
                    Daily sales
                  </ThemedText>
                  <ThemedText type="small" style={styles.chartSubtitle}>
                    Recorded totals · last 7 days
                  </ThemedText>
                </View>
              </View>
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={translateText(`Daily sales for the last seven days: ${weeklySales
                  .map(
                    ({ day, sales: total }) =>
                      `${day}, ${formatCompactPesos(total)}`,
                  )
                  .join(", ")}`, language)}>
                <View style={styles.barChart}>
                  {weeklySales.map(({ day, sales: total }, index) => {
                    const colors = [BRAND_PURPLE, AMBER, GREEN, RED];
                    return (
                      <View key={day} style={styles.barColumn}>
                        <ThemedText
                          style={styles.barValue}
                          numberOfLines={1}>
                          {formatCompactPesos(total)}
                        </ThemedText>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                height:
                                  maxWeeklySales > 0 && total > 0
                                    ? Math.max(
                                        (total / maxWeeklySales) * 106,
                                        8,
                                      )
                                    : 0,
                                backgroundColor: colors[index % colors.length],
                              },
                            ]}
                          />
                        </View>
                        <ThemedText style={styles.barLabel}>{day}</ThemedText>
                      </View>
                    );
                  })}
                </View>
              </View>
              <ThemedText type="small" style={styles.chartFootnote}>
                {maxWeeklySales > 0
                  ? "Based on saved sales transactions."
                  : "No sales recorded in the last 7 days."}
              </ThemedText>
            </View>

            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <View style={styles.chartHeading}>
                  <ThemedText type="smallBold" style={styles.chartTitle}>
                    Popular products
                  </ThemedText>
                  <ThemedText type="small" style={styles.chartSubtitle}>
                    Units sold · last 7 days
                  </ThemedText>
                </View>
              </View>
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={translateText(`Top products by units sold: ${popularProducts
                  .map(({ name, units }) => `${name}, ${formatUnits(units)} units`)
                  .join(", ")}`, language)}>
                {popularProducts.length === 0 ? (
                  <ThemedText type="small" style={styles.chartFootnote}>
                    No product sales recorded in the last 7 days.
                  </ThemedText>
                ) : (
                  popularProducts.map(({ name, units }, index) => {
                    const colors = [BRAND_PURPLE, AMBER, GREEN, RED];
                    const ratio =
                      maxProductUnits > 0 ? units / maxProductUnits : 0;
                    return (
                      <View key={name} style={styles.productChartRow}>
                        <View style={styles.productChartLabels}>
                          <ThemedText
                            type="small"
                            numberOfLines={1}
                            style={styles.productChartName}>
                            {name}
                          </ThemedText>
                          <ThemedText style={styles.productChartUnits}>
                            {formatUnits(units)} units
                          </ThemedText>
                        </View>
                        <View style={styles.horizontalBarTrack}>
                          <View
                            style={[
                              styles.horizontalBarFill,
                              {
                                width: `${Math.round(ratio * 100)}%` as `${number}%`,
                                backgroundColor: colors[index % colors.length],
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            {profitExpensesEnabled ? (
              <ProfitExpensesPanel
                sales={sales}
                saleItems={saleItems}
                products={products}
              />
            ) : pluginSettingError ? (
              <ThemedText type="small" style={styles.errorText}>
                {translateText(
                  "Profit & expenses setting could not be loaded:",
                  language,
                )}{" "}
                {pluginSettingError}
              </ThemedText>
            ) : null}

            {/* Needs restock */}
            <ThemedText type="smallBold" style={styles.sectionTitle}>
              Needs restock
            </ThemedText>
            {restock.length === 0 ? (
              <View style={styles.goodCard}>
                <ThemedText style={styles.goodText}>
                  All products are well stocked 🎉
                </ThemedText>
              </View>
            ) : (
              restock.map(({ product, quantity, reorder }) => {
                const isOut = quantity <= 0;
                return (
                  <View key={product.id} style={styles.restockRow}>
                    <View style={styles.productAvatar}>
                      <ThemedText style={styles.productAvatarText}>
                        {product.product_name.slice(0, 1).toUpperCase()}
                      </ThemedText>
                    </View>
                    <View style={styles.restockMiddle}>
                      <ThemedText
                        type="smallBold"
                        style={styles.productName}
                        translate={false}>
                        {product.product_name}
                      </ThemedText>
                      <ThemedText type="small" style={styles.muted}>
                        Reorder at {reorder} {product.unit}
                      </ThemedText>
                    </View>
                    <View
                      style={[
                        styles.stockPill,
                        { backgroundColor: isOut ? RED_BG : AMBER_BG },
                      ]}>
                      <ThemedText
                        type="smallBold"
                        style={{ color: isOut ? RED : AMBER }}>
                        {isOut ? "Out" : `${quantity} left`}
                      </ThemedText>
                    </View>
                  </View>
                );
              })
            )}

            <View style={{ height: BottomTabInset + 24 }} />
          </ScrollView>
        )}
        {!loading && !error && refreshing ? (
          <StoreSkeletonOverlay variant="dashboard" />
        ) : null}
      </View>
    </View>
  );
}

function StatCard({
  label,
  value,
  tint,
  bg,
  small,
}: {
  label: string;
  value: number | string;
  tint: string;
  bg: string;
  small?: boolean;
}) {
  return (
    <View style={[styles.statCard, { backgroundColor: bg }]}>
      <ThemedText
        style={[styles.statValue, { color: tint }, small && styles.statValueSmall]}>
        {value}
      </ThemedText>
      <ThemedText type="small" style={styles.statLabel}>
        {label}
      </ThemedText>
    </View>
  );
}

function buildWeeklySalesReport(
  sales: Sale[],
  saleItems: SaleItem[],
  now = new Date(),
  language: "en" | "tl" = "en",
) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return {
      date: formatLocalDateKey(date),
      day: date.toLocaleDateString(language === "tl" ? "tl-PH" : "en-PH", {
        weekday: "short",
      }),
    };
  });
  const salesByDate = new Map<string, number>();
  for (const { date } of days) salesByDate.set(date, 0);

  const saleIdsInRange = new Set<number>();
  for (const sale of sales) {
    const date = getLocalDateKey(sale.transaction_date);
    if (!date || !salesByDate.has(date)) continue;
    const amount = Number(sale.total_amount);
    if (Number.isFinite(amount)) {
      salesByDate.set(date, (salesByDate.get(date) ?? 0) + amount);
    }
    saleIdsInRange.add(sale.id);
  }

  const productTotals = new Map<string, { name: string; units: number }>();
  for (const item of saleItems) {
    if (!saleIdsInRange.has(item.sale_id)) continue;
    const name = item.product_name.trim();
    const units = Number(item.quantity);
    if (!name || !Number.isFinite(units) || units <= 0) continue;

    const key = name.toLowerCase();
    const product = productTotals.get(key);
    if (product) product.units += units;
    else productTotals.set(key, { name, units });
  }

  return {
    weeklySales: days.map(({ date, day }) => ({
      day,
      sales: salesByDate.get(date) ?? 0,
    })),
    popularProducts: [...productTotals.values()]
      .sort(
        (first, second) =>
          second.units - first.units ||
          first.name.localeCompare(second.name),
      )
      .slice(0, 4),
  };
}

function getLocalDateKey(value: string): string | null {
  const dateOnly = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  if (dateOnly && !hasTimezone) return dateOnly[1];

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatLocalDateKey(date);
}

function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatCompactPesos(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `₱${(value / 1_000_000).toFixed(1)}m`;
  }
  if (Math.abs(value) >= 1_000) return `₱${(value / 1_000).toFixed(1)}k`;
  return `₱${Math.round(value).toLocaleString("en-PH")}`;
}

function formatUnits(value: number): string {
  return value.toLocaleString("en-PH", { maximumFractionDigits: 2 });
}

const styles = createAdaptiveStyles({
  container: { flex: 1, backgroundColor: SURFACE },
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
  scroll: { padding: 20, paddingBottom: 24 },
  hero: {
    width: "100%",
    maxWidth: 640,
    aspectRatio: 1.5,
    alignSelf: "center",
    marginBottom: 22,
    borderRadius: 22,
    overflow: "hidden",
  },
  heroImage: { width: "100%", height: "100%" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
  errorText: { color: RED, textAlign: "center" },
  retryButton: { paddingVertical: 4 },

  // Stats
  cardGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: "47%",
    borderRadius: 18,
    padding: 16,
    gap: 2,
  },
  statValue: { fontSize: 30, lineHeight: 34, fontWeight: "800" },
  statValueSmall: { fontSize: 24, lineHeight: 30 },
  statLabel: { color: MUTED, fontWeight: "600" },

  // Sections
  sectionTitle: { color: INK, fontSize: 16, marginTop: 22, marginBottom: 12 },

  chartCard: {
    gap: 14,
    marginBottom: 14,
    padding: 16,
    borderRadius: 18,
    backgroundColor: StoreColors.surface,
    borderWidth: 1,
    borderColor: StoreColors.line,
  },
  chartHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  chartHeading: { gap: 2 },
  chartTitle: { color: INK },
  chartSubtitle: { color: MUTED, fontSize: 11 },
  barChart: {
    height: 148,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 7,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 5,
  },
  barValue: { color: MUTED, fontSize: 9, lineHeight: 12 },
  barTrack: {
    width: 22,
    height: 106,
    justifyContent: "flex-end",
    overflow: "hidden",
    borderRadius: 9,
    backgroundColor: BRAND_LAVENDER,
  },
  barFill: { width: "100%", borderRadius: 9 },
  barLabel: { color: MUTED, fontSize: 10, lineHeight: 14 },
  chartFootnote: { color: MUTED, fontSize: 10 },
  productChartRow: { gap: 7, marginBottom: 12 },
  productChartLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  productChartName: { flex: 1, color: INK, fontSize: 12 },
  productChartUnits: { color: MUTED, fontSize: 10 },
  horizontalBarTrack: {
    height: 10,
    overflow: "hidden",
    borderRadius: 6,
    backgroundColor: BRAND_LAVENDER,
  },
  horizontalBarFill: { height: "100%", borderRadius: 6 },

  // Restock list
  goodCard: {
    padding: 18,
    borderRadius: 18,
    backgroundColor: GREEN_BG,
    alignItems: "center",
  },
  goodText: { color: GREEN, fontWeight: "700" },
  restockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
  },
  productAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: BRAND_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  productAvatarText: { color: BRAND_PURPLE, fontWeight: "800", fontSize: 18 },
  restockMiddle: { flex: 1, gap: 2 },
  productName: { color: INK, fontSize: 15 },
  muted: { color: MUTED },
  stockPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
});