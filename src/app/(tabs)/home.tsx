import { useCallback, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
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
import type { Inventory } from "@backend/models/Inventory";
import type { Product } from "@backend/models/Product";
import type { DebtAccountSummary } from "@backend/models/DebtLedger";
import { routes } from "@backend/routes";

/**
 * Home dashboard.
 *
 * Card-based overview of inventory health, sample sales trends, and restocking.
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
const SAMPLE_WEEKLY_SALES = [
  { day: "Mon", sales: 420 },
  { day: "Tue", sales: 560 },
  { day: "Wed", sales: 390 },
  { day: "Thu", sales: 680 },
  { day: "Fri", sales: 740 },
  { day: "Sat", sales: 920 },
  { day: "Sun", sales: 630 },
] as const;
const SAMPLE_TOP_PRODUCTS = [
  { name: "Instant noodles", units: 36 },
  { name: "Coffee sachets", units: 28 },
  { name: "Canned goods", units: 21 },
  { name: "Juice drinks", units: 15 },
] as const;
const MAX_SAMPLE_SALES = Math.max(
  ...SAMPLE_WEEKLY_SALES.map((entry) => entry.sales),
);
const MAX_SAMPLE_PRODUCT_UNITS = Math.max(
  ...SAMPLE_TOP_PRODUCTS.map((entry) => entry.units),
);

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
  useColorScheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [debtAccounts, setDebtAccounts] = useState<DebtAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [productRes, inventoryRes, debtRes] = await Promise.all([
        routes.products.list(),
        routes.inventory.list(),
        routes.debtLedger.listAccounts(),
      ]);
      if (productRes.ok) setProducts(productRes.data);
      else setError(productRes.error);
      if (inventoryRes.ok) setInventory(inventoryRes.data);
      if (debtRes.ok) setDebtAccounts(debtRes.data);
      else setError(debtRes.error);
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
                accessibilityLabel="Illustration of a neighborhood sari-sari store"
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

            {/* Placeholder charts until sales reporting is connected. */}
            <ThemedText type="smallBold" style={styles.sectionTitle}>
              Store trends
            </ThemedText>
            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <View style={styles.chartHeading}>
                  <ThemedText type="smallBold" style={styles.chartTitle}>
                    Weekly sales
                  </ThemedText>
                  <ThemedText type="small" style={styles.chartSubtitle}>
                    Daily sample totals
                  </ThemedText>
                </View>
                <View style={styles.sampleBadge}>
                  <ThemedText type="smallBold" style={styles.sampleBadgeText}>
                    SAMPLE
                  </ThemedText>
                </View>
              </View>
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel="Sample weekly sales bar chart in pesos">
                <View style={styles.barChart}>
                  {SAMPLE_WEEKLY_SALES.map(({ day, sales }, index) => {
                    const colors = [BRAND_PURPLE, AMBER, GREEN, RED];
                    return (
                      <View key={day} style={styles.barColumn}>
                        <ThemedText style={styles.barValue}>
                          ₱{sales}
                        </ThemedText>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                height: Math.max(
                                  (sales / MAX_SAMPLE_SALES) * 106,
                                  8,
                                ),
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
                Placeholder figures · not connected to sales yet
              </ThemedText>
            </View>

            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <View style={styles.chartHeading}>
                  <ThemedText type="smallBold" style={styles.chartTitle}>
                    Popular products
                  </ThemedText>
                  <ThemedText type="small" style={styles.chartSubtitle}>
                    Sample units sold this week
                  </ThemedText>
                </View>
                <View style={styles.sampleBadge}>
                  <ThemedText type="smallBold" style={styles.sampleBadgeText}>
                    SAMPLE
                  </ThemedText>
                </View>
              </View>
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel="Sample horizontal bar chart of popular products">
                {SAMPLE_TOP_PRODUCTS.map(({ name, units }, index) => {
                  const colors = [BRAND_PURPLE, AMBER, GREEN, RED];
                  const ratio = units / MAX_SAMPLE_PRODUCT_UNITS;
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
                          {units} units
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
                })}
              </View>
              <ThemedText type="small" style={styles.chartFootnote}>
                Example data only · replace with real sales reports later
              </ThemedText>
            </View>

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
                      <ThemedText type="smallBold" style={styles.productName}>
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
  sampleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: AMBER_BG,
  },
  sampleBadgeText: { color: AMBER, fontSize: 9, letterSpacing: 0.5 },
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