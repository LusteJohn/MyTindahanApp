import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";

import { ProductUtangForm } from "@/components/product-utang-form";
import { StoreHeader } from "@/components/store-header";
import { StoreSkeleton } from "@/components/store-skeleton";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { createAdaptiveStyles, StoreColors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import type { Customer } from "@backend/models/Customer";
import type { CustomerGroup } from "@backend/models/CustomerGroup";
import type { Inventory } from "@backend/models/Inventory";
import type { Product } from "@backend/models/Product";
import { routes } from "@backend/routes";

export default function ProductUtangScreen() {
  useColorScheme();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [customerResult, groupResult, productResult, inventoryResult] =
        await Promise.all([
          routes.customers.list(),
          routes.customerGroups.list(),
          routes.products.list(),
          routes.inventory.list(),
        ]);

      if (!customerResult.ok) throw new Error(customerResult.error);
      if (!groupResult.ok) throw new Error(groupResult.error);
      if (!productResult.ok) throw new Error(productResult.error);
      if (!inventoryResult.ok) throw new Error(inventoryResult.error);

      setCustomers(customerResult.data);
      setGroups(groupResult.data);
      setProducts(productResult.data);
      setInventory(inventoryResult.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading) {
    return (
      <ThemedView style={styles.stateScreen}>
        <StoreHeader
          title="New customer utang"
          subtitle="Choose a customer and the products they need."
          compact
          eyebrow="MyTindahan · CUSTOMER CREDIT"
        />
        <View style={styles.skeleton}>
          <StoreSkeleton variant="list" />
        </View>
      </ThemedView>
    );
  }

  if (error) {
    return (
      <ThemedView style={styles.stateScreen}>
        <StoreHeader
          title="New customer utang"
          subtitle="Choose a customer and the products they need."
          compact
          eyebrow="MyTindahan · CUSTOMER CREDIT"
        />
        <View style={styles.errorContent}>
          <ThemedText type="small" style={styles.errorText}>
            {error}
          </ThemedText>
          <Pressable onPress={() => void load()} style={styles.retryButton}>
            <ThemedText type="smallBold" style={styles.retryText}>
              Retry
            </ThemedText>
          </Pressable>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ThemedText type="smallBold" style={styles.backText}>
              Back
            </ThemedText>
          </Pressable>
        </View>
      </ThemedView>
    );
  }

  return (
    <ProductUtangForm
      customers={customers}
      groups={groups}
      products={products}
      inventory={inventory}
      onClose={() => router.back()}
      onSaved={() => router.back()}
    />
  );
}

const styles = createAdaptiveStyles({
  stateScreen: { flex: 1 },
  skeleton: { flex: 1, paddingHorizontal: 16 },
  errorContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  errorText: { color: StoreColors.red, textAlign: "center" },
  retryButton: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: StoreColors.primary,
  },
  retryText: { color: "#FFFFFF" },
  backButton: { padding: 12 },
  backText: { color: StoreColors.primary },
});
