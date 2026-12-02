import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { ThemedText } from "@/components/themed-text";
import { BottomTabInset, MaxContentWidth } from "@/constants/theme";
import type { Inventory } from "@backend/models/Inventory";
import type { Product } from "@backend/models/Product";
import { routes } from "@backend/routes";

/**
 * Home dashboard.
 *
 * Card-based overview of the store: total products, low stock, and
 * out-of-stock counts, plus quick actions and a "needs restock" list.
 *
 * UI follows the same MySariStore design language as products.tsx:
 * dark purple app bar, rounded white sheet, lavender accents.
 */

const BRAND_PURPLE = "#4B1FA8";
const BRAND_DARK = "#24145F";
const BRAND_LAVENDER = "#F1ECFA";
const SURFACE = "#FFFFFF";
const INK = "#1E1637";
const MUTED = "#7B7590";
const GREEN = "#16834A";
const GREEN_BG = "#E7F6EE";
const AMBER = "#B26A00";
const AMBER_BG = "#FDF1DC";
const RED = "#C62828";
const RED_BG = "#FDECEC";
const SHEET_RADIUS = 28;

export default function HomeScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [productRes, inventoryRes] = await Promise.all([
        routes.products.list(),
        routes.inventory.list(),
      ]);
      if (productRes.ok) setProducts(productRes.data);
      else setError(productRes.error);
      if (inventoryRes.ok) setInventory(inventoryRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Join inventory onto products by product_id.
  const stockByProduct = new Map<number, Inventory>();
  for (const inv of inventory) stockByProduct.set(inv.product_id, inv);

  let lowStock = 0;
  let outOfStock = 0;
  let inventoryValue = 0;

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
      {/* Dark purple app bar */}
      <SafeAreaView edges={["top"]} style={styles.headerSafe}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <ThemedText style={styles.brandSmall}>MyTindahan</ThemedText>
            <ThemedText type="subtitle" style={styles.headerTitle}>
              Dashboard
            </ThemedText>
          </View>
          <View style={styles.avatar}>
            <ThemedText style={styles.avatarText}>OS</ThemedText>
          </View>
        </View>
      </SafeAreaView>

      <View style={styles.body}>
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
        ) : (
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}>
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: SURFACE },
  headerSafe: { backgroundColor: BRAND_DARK },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 34,
    backgroundColor: BRAND_DARK,
  },
  headerText: { gap: 2 },
  brandSmall: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "600" },
  headerTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "800" },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#FFFFFF", fontWeight: "800" },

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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
  errorText: { color: "#c0392b", textAlign: "center" },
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
    backgroundColor: "#F7F4FC",
    borderWidth: 1,
    borderColor: "#EEE7F8",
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
    borderBottomColor: "#EEE9F5",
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