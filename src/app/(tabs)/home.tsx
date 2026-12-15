import { useCallback, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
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
 * Card-based overview of the store: total products, low stock, and
 * out-of-stock counts, plus quick actions and a "needs restock" list.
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

            {/* Quick actions */}
            <ThemedText type="smallBold" style={styles.sectionTitle}>
              Quick actions
            </ThemedText>
            <View style={styles.actionRow}>
              <ActionCard
                icon="📦"
                label="Products"
                onPress={() => router.push("/products")}
              />
              <ActionCard
                icon="🔄"
                label="Movements"
                onPress={() => router.push("/products")}
              />
              <ActionCard
                icon="➕"
                label="Add new"
                onPress={() => router.push("/products")}
              />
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

function ActionCard({
  icon,
  label,
  onPress,
}: {
  icon: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}>
      <ThemedText style={styles.actionIcon}>{icon}</ThemedText>
      <ThemedText type="small" style={styles.actionLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = createAdaptiveStyles({
  container: { flex: 1, backgroundColor: SURFACE },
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

  // Quick actions
  actionRow: { flexDirection: "row", gap: 12 },
  actionCard: {
    flex: 1,
    alignItems: "center",
    gap: 8,
    paddingVertical: 18,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: StoreColors.line,
  },
  actionIcon: { fontSize: 24 },
  actionLabel: { color: INK, fontWeight: "700" },
  pressed: { opacity: 0.6 },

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