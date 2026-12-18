import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";

import {
  LocalizedImage as Image,
  LocalizedPressable as Pressable,
} from "@/components/localized-controls";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
import { StoreHeader } from "@/components/store-header";
import { ThemedText } from "@/components/themed-text";
import {
  translateText,
  useAppAlert,
  useAppLanguage,
} from "@/components/app-language-provider";
import {
  createAdaptiveStyles,
  MaxContentWidth,
  StoreColors,
} from "@/constants/theme";
import { resolveProductImageSource } from "@/constants/product-images";
import { routes } from "@backend/routes";
import type { Category } from "@backend/models/Category";
import type { Customer } from "@backend/models/Customer";
import type { Inventory } from "@backend/models/Inventory";
import type { Product } from "@backend/models/Product";

type CartLine = {
  product: Product;
  quantity: number;
  subtotal: number;
};

export default function BuyScreen() {
  const showAlert = useAppAlert();
  const { language } = useAppLanguage();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
    null,
  );
  const [discountInput, setDiscountInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [productResult, inventoryResult, categoryResult, customerResult] =
        await Promise.all([
          routes.products.list(),
          routes.inventory.list(),
          routes.categories.list(),
          routes.customers.list(),
        ]);
      const failures: string[] = [];
      if (productResult.ok) {
        setProducts(
          productResult.data.filter(
            (product) => product.status?.toLowerCase() === "active",
          ),
        );
      } else {
        setProducts([]);
        failures.push(productResult.error);
      }

      if (inventoryResult.ok) {
        setInventory(inventoryResult.data);
      } else {
        setInventory([]);
        failures.push(inventoryResult.error);
      }

      if (categoryResult.ok) {
        setCategories(
          categoryResult.data.filter(
            (category) => category.status?.toLowerCase() === "active",
          ),
        );
      } else {
        setCategories([]);
        failures.push(categoryResult.error);
      }

      if (customerResult.ok) {
        const activeCustomers = customerResult.data.filter(
          (customer) => customer.status?.toLowerCase() === "active",
        );
        setCustomers(activeCustomers);
        setSelectedCustomerId((current) =>
          current != null &&
          activeCustomers.some((customer) => customer.id === current)
            ? current
            : null,
        );
      } else {
        setCustomers([]);
        setSelectedCustomerId(null);
        failures.push(customerResult.error);
      }
      if (failures.length > 0) setError(failures.join("\n"));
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

  const stockByProduct = useMemo(
    () => new Map(inventory.map((entry) => [entry.product_id, entry.quantity])),
    [inventory],
  );
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        activeCategoryId === null ||
        product.category_id === activeCategoryId;
      const matchesSearch =
        !query ||
        `${product.product_name} ${product.barcode ?? ""}`
          .toLocaleLowerCase()
          .includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategoryId, products, search]);
  const selectedCustomer = customers.find(
    (customer) => customer.id === selectedCustomerId,
  );
  const matchingCustomers = useMemo(() => {
    const query = customerSearch.trim().toLocaleLowerCase();
    return customers
      .filter((customer) =>
        !query ||
        `${customer.first_name} ${customer.last_name} ${customer.customer_code} ${customer.contact_number ?? ""}`
          .toLocaleLowerCase()
          .includes(query),
      )
      .slice(0, 8);
  }, [customerSearch, customers]);
  const cartLines = useMemo<CartLine[]>(
    () =>
      products.flatMap((product) => {
        const quantity = Number(quantities[product.id] ?? 0);
        if (!Number.isFinite(quantity) || quantity <= 0) return [];
        return [
          {
            product,
            quantity,
            subtotal: roundMoney(quantity * product.selling_price),
          },
        ];
      }),
    [products, quantities],
  );
  const subtotal = roundMoney(
    cartLines.reduce((total, item) => total + item.subtotal, 0),
  );
  const discount = discountInput.trim() === "" ? 0 : Number(discountInput);
  const discountIsValid =
    Number.isFinite(discount) && discount >= 0 && discount <= subtotal;
  const total = discountIsValid ? roundMoney(subtotal - discount) : 0;
  const hasStockIssue = cartLines.some(
    (line) => line.quantity > (stockByProduct.get(line.product.id) ?? 0),
  );
  const hasInvalidQuantity = products.some((product) => {
    const value = quantities[product.id];
    return (
      value != null &&
      value.trim() !== "" &&
      (!Number.isFinite(Number(value)) || Number(value) < 0)
    );
  });
  const selectedQuantity = cartLines.reduce(
    (count, line) => count + line.quantity,
    0,
  );

  function changeQuantity(productId: number, value: string) {
    if (!/^\d*\.?\d*$/.test(value)) return;
    setQuantities((current) => ({ ...current, [productId]: value }));
    setError(null);
  }

  function adjustQuantity(product: Product, change: number) {
    const currentQuantity = Number(quantities[product.id] ?? 0);
    const availableStock = stockByProduct.get(product.id) ?? 0;
    const nextQuantity = Math.min(
      availableStock,
      Math.max(0, currentQuantity + change),
    );
    setQuantities((current) => ({
      ...current,
      [product.id]: nextQuantity === 0 ? "" : String(nextQuantity),
    }));
    setError(null);
  }

  async function checkout(transactionNumber: string) {
    setError(null);
    if (cartLines.length === 0) {
      setError("Add at least one product.");
      return;
    }
    if (selectedCustomerId == null) {
      setError("Select a customer before recording a sale.");
      return;
    }
    if (hasInvalidQuantity) {
      setError("Enter a valid product quantity.");
      return;
    }
    if (hasStockIssue) {
      setError("Selected quantity exceeds available stock.");
      return;
    }
    if (!Number.isFinite(discount) || discount < 0) {
      setError("Discount must be zero or greater.");
      return;
    }
    if (discount > subtotal) {
      setError("Discount cannot exceed the sale subtotal.");
      return;
    }

    setSaving(true);
    try {
      const result = await routes.sales.checkout({
        sale: {
          transaction_number: transactionNumber,
          customer_id: selectedCustomerId,
          sale_type: "CASH",
          payment_status: "PAID",
          subtotal,
          discount: roundMoney(discount),
          total_amount: total,
        },
        items: cartLines.map(({ product, quantity }) => ({
          product_id: product.id,
          product_name: product.product_name,
          quantity,
          unit_price: product.selling_price,
        })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setQuantities({});
      setDiscountInput("");
      await load(true);
      showAlert("Sale recorded", `${transactionNumber}\n${formatPeso(total)}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  }

  const cartSummary = cartLines.length > 0 ? (
    <View style={styles.cartCard}>
      <ThemedText type="smallBold" style={styles.sectionTitle}>
        {translateText("Cart", language)} · {cartLines.length}{" "}
        {translateText("selected", language)}
      </ThemedText>
      {cartLines.map((line) => (
        <View key={line.product.id} style={styles.cartLine}>
          <View style={styles.cartLineName}>
            <ThemedText
              type="smallBold"
              numberOfLines={1}
              style={styles.productName}
              translate={false}>
              {line.product.product_name}
            </ThemedText>
            <ThemedText type="small" style={styles.muted}>
              {formatQuantity(line.quantity)} ×{" "}
              {formatPeso(line.product.selling_price)}
            </ThemedText>
          </View>
          <ThemedText type="smallBold" style={styles.cartLineTotal}>
            {formatPeso(line.subtotal)}
          </ThemedText>
        </View>
      ))}
    </View>
  ) : null;

  return (
    <View style={styles.screen}>
      <StoreHeader
        title="Buy"
        subtitle="Record products a customer is purchasing. Quantity and totals update as you build the sale."
        count={products.length}
        compact
        eyebrow="YOUR LOCAL STORE"
      />
      {loading && products.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={StoreColors.primary} />
          <ThemedText type="small" style={styles.muted}>
            Loading products…
          </ThemedText>
        </View>
      ) : error && products.length === 0 ? (
        <View style={styles.center}>
          <ThemedText type="small" style={styles.error}>
            {error}
          </ThemedText>
          <Pressable
            onPress={() => void load()}
            accessibilityRole="button"
            style={styles.retryButton}>
            <ThemedText type="linkPrimary">Retry</ThemedText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.customerCard}>
            <View style={styles.customerHeader}>
              <ThemedText type="smallBold" style={styles.sectionTitle}>
                {translateText("Customer", language)}
              </ThemedText>
              {selectedCustomer ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSelectedCustomerId(null);
                    setCustomerSearch("");
                    setError(null);
                  }}
                  style={styles.changeCustomerButton}>
                  <ThemedText
                    type="smallBold"
                    style={styles.changeCustomerText}>
                    {translateText("Change customer", language)}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
            {selectedCustomer ? (
              <View style={styles.selectedCustomer}>
                <ThemedText
                  type="smallBold"
                  style={styles.productName}
                  translate={false}>
                  {selectedCustomer.first_name} {selectedCustomer.last_name}
                </ThemedText>
                <ThemedText
                  type="small"
                  style={styles.muted}
                  translate={false}>
                  {selectedCustomer.customer_code}
                  {selectedCustomer.contact_number
                    ? ` · ${selectedCustomer.contact_number}`
                    : ""}
                </ThemedText>
              </View>
            ) : (
              <>
                <ThemedText type="small" style={styles.muted}>
                  {customers.length === 0
                    ? "No active customers available. Add a customer first."
                    : "Select a customer to record this sale."}
                </ThemedText>
                <TextInput
                  style={styles.customerSearchInput}
                  value={customerSearch}
                  onChangeText={setCustomerSearch}
                  placeholder="Search customers by name, code, or phone"
                  accessibilityLabel="Search customers by name, code, or phone"
                  placeholderTextColor={StoreColors.muted}
                />
                {matchingCustomers.length > 0 ? (
                  <ScrollView
                    style={styles.customerOptions}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled">
                    {matchingCustomers.map((customer) => (
                      <Pressable
                        key={customer.id}
                        accessibilityRole="button"
                        onPress={() => {
                          setSelectedCustomerId(customer.id);
                          setCustomerSearch("");
                          setError(null);
                        }}
                        style={styles.customerOption}>
                        <ThemedText
                          type="smallBold"
                          style={styles.productName}
                          translate={false}>
                          {customer.first_name} {customer.last_name}
                        </ThemedText>
                        <ThemedText
                          type="small"
                          style={styles.muted}
                          translate={false}>
                          {customer.customer_code}
                          {customer.contact_number
                            ? ` · ${customer.contact_number}`
                            : ""}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : customerSearch.trim() ? (
                  <ThemedText type="small" style={styles.muted}>
                    No customers match your search.
                  </ThemedText>
                ) : null}
              </>
            )}
            <ThemedText type="small" style={styles.customerHint}>
              Customer purchases are saved as cash sales. For credit, use Utang.
            </ThemedText>
          </View>
          <View style={styles.searchBox}>
            <ThemedText style={styles.searchIcon}>⌕</ThemedText>
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search products by name or barcode"
              accessibilityLabel="Search products by name or barcode"
              placeholderTextColor={StoreColors.muted}
              returnKeyType="search"
            />
          </View>
          {categories.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryRow}>
              <CategoryChip
                label="All categories"
                selected={activeCategoryId === null}
                onPress={() => setActiveCategoryId(null)}
              />
              {categories.map((category) => (
                <CategoryChip
                  key={category.id}
                  label={category.category_name}
                  selected={activeCategoryId === category.id}
                  onPress={() => setActiveCategoryId(category.id)}
                />
              ))}
            </ScrollView>
          ) : null}
          <FlatList
            data={filteredProducts}
            keyExtractor={(item) => String(item.id)}
            style={styles.productListViewport}
            contentContainerStyle={styles.productList}
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            ListHeaderComponent={
              <ThemedText type="small" style={styles.capacityHint}>
                Available stock sets the maximum quantity for each item.
              </ThemedText>
            }
            ListEmptyComponent={
              <View style={styles.empty}>
                <ThemedText type="smallBold" style={styles.productName}>
                  {products.length === 0
                    ? "No active products available."
                    : "No products match your search."}
                </ThemedText>
                {products.length === 0 ? (
                  <ThemedText type="small" style={styles.muted}>
                    Add products and stock before recording a sale.
                  </ThemedText>
                ) : null}
              </View>
            }
            renderItem={({ item }) => {
              const stock = stockByProduct.get(item.id) ?? 0;
              const rawQuantity = quantities[item.id] ?? "";
              const quantity = Number(rawQuantity || 0);
              const isSelected = Number.isFinite(quantity) && quantity > 0;
              const overStock = isSelected && quantity > stock;
              const imageSource = resolveProductImageSource(item.image_uri);
              return (
                <View style={styles.productCard}>
                  {imageSource ? (
                    <Image
                      source={imageSource}
                      accessibilityLabel={`${item.product_name} image`}
                      resizeMode="contain"
                      style={styles.productImage}
                    />
                  ) : (
                    <View style={styles.productImagePlaceholder}>
                      <ThemedText
                        type="smallBold"
                        style={styles.productImagePlaceholderText}
                        translate={false}>
                        {item.product_name.charAt(0).toUpperCase()}
                      </ThemedText>
                    </View>
                  )}
                  <View style={styles.productCopy}>
                    <ThemedText
                      type="smallBold"
                      numberOfLines={2}
                      style={styles.productName}
                      translate={false}>
                      {item.product_name}
                    </ThemedText>
                    <ThemedText type="small" style={styles.muted}>
                      {formatPeso(item.selling_price)} / {item.unit}
                    </ThemedText>
                    <ThemedText
                      type="smallBold"
                      style={[
                        styles.stockLabel,
                        stock <= 0 && styles.stockUnavailable,
                      ]}>
                      {translateText("Available", language)}:{" "}
                      {formatQuantity(stock)} {item.unit}
                    </ThemedText>
                    {overStock ? (
                      <ThemedText type="smallBold" style={styles.error}>
                        {translateText("Capacity reached", language)} ·{" "}
                        {translateText("Available", language)}{" "}
                        {formatQuantity(stock)}
                      </ThemedText>
                    ) : null}
                  </View>
                  <View style={styles.quantityControl}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove one ${item.product_name}`}
                      accessibilityState={{
                        disabled: !isSelected || stock <= 0,
                      }}
                      disabled={!isSelected || stock <= 0}
                      onPress={() => adjustQuantity(item, -1)}
                      style={[
                        styles.quantityButton,
                        (!isSelected || stock <= 0) && styles.buttonDisabled,
                      ]}>
                      <ThemedText type="smallBold" style={styles.quantityButtonText}>
                        −
                      </ThemedText>
                    </Pressable>
                    <TextInput
                      accessibilityLabel={`${item.product_name} quantity`}
                      value={rawQuantity}
                      onChangeText={(value) => changeQuantity(item.id, value)}
                      keyboardType="decimal-pad"
                      maxLength={10}
                      placeholder="0"
                      placeholderTextColor={StoreColors.muted}
                      style={[styles.quantityInput, overStock && styles.quantityInputError]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add one ${item.product_name}`}
                      accessibilityState={{
                        disabled: stock <= 0 || quantity >= stock,
                      }}
                      disabled={stock <= 0 || quantity >= stock}
                      onPress={() => adjustQuantity(item, 1)}
                      style={[
                        styles.quantityButton,
                        (stock <= 0 || quantity >= stock) &&
                          styles.buttonDisabled,
                      ]}>
                      <ThemedText type="smallBold" style={styles.quantityButtonText}>
                        +
                      </ThemedText>
                    </Pressable>
                  </View>
                </View>
              );
            }}
            ListFooterComponent={cartSummary ?? undefined}
          />
          <SafeAreaView style={styles.checkoutFooter} edges={["bottom"]}>
            <View style={styles.discountRow}>
              <ThemedText type="smallBold" style={styles.discountLabel}>
                Sale discount (optional)
              </ThemedText>
              <TextInput
                accessibilityLabel="Sale discount (optional)"
                style={styles.discountInput}
                value={discountInput}
                onChangeText={(value) => {
                  if (/^\d*\.?\d*$/.test(value)) setDiscountInput(value);
                }}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={StoreColors.muted}
              />
            </View>
            <View style={styles.summaryRow}>
              <ThemedText type="small" style={styles.muted}>
                Subtotal · {cartLines.length}{" "}
                {translateText("selected", language)} ·{" "}
                {formatQuantity(selectedQuantity)}{" "}
                {translateText("items · quantity", language)}
              </ThemedText>
              <ThemedText type="smallBold" style={styles.summaryAmount}>
                {formatPeso(subtotal)}
              </ThemedText>
            </View>
            {discount > 0 && Number.isFinite(discount) ? (
              <View style={styles.summaryRow}>
                <ThemedText type="small" style={styles.muted}>
                  Discount
                </ThemedText>
                <ThemedText type="smallBold" style={styles.summaryAmount}>
                  −{formatPeso(discount)}
                </ThemedText>
              </View>
            ) : null}
            <View style={styles.totalRow}>
              <ThemedText type="smallBold" style={styles.totalLabel}>
                Total due
              </ThemedText>
              <ThemedText type="subtitle" style={styles.totalAmount}>
                {formatPeso(total)}
              </ThemedText>
            </View>
            {error ? (
              <ThemedText type="small" style={styles.error}>
                {error}
              </ThemedText>
            ) : null}
            {!discountIsValid && discountInput.trim() !== "" ? (
              <ThemedText type="small" style={styles.error}>
                {!Number.isFinite(discount)
                  ? "Enter a valid discount amount."
                  : "Discount cannot exceed the sale subtotal."}
              </ThemedText>
            ) : null}
            {hasInvalidQuantity ? (
              <ThemedText type="small" style={styles.error}>
                Enter a valid product quantity.
              </ThemedText>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => void checkout(createTransactionNumber())}
              disabled={
                saving ||
                selectedCustomerId == null ||
                cartLines.length === 0 ||
                hasStockIssue ||
                hasInvalidQuantity ||
                !discountIsValid
              }
              style={[
                styles.checkoutButton,
                (saving ||
                  selectedCustomerId == null ||
                  cartLines.length === 0 ||
                  hasStockIssue ||
                  hasInvalidQuantity ||
                  !discountIsValid) &&
                  styles.checkoutButtonDisabled,
              ]}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ThemedText type="smallBold" style={styles.checkoutButtonText}>
                  Record purchase · {formatPeso(total)}
                </ThemedText>
              )}
            </Pressable>
          </SafeAreaView>
        </View>
      )}
    </View>
  );
}

function CategoryChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.categoryChip, selected && styles.categoryChipSelected]}>
      <ThemedText
        type="smallBold"
        style={{
          color: selected ? "#FFFFFF" : StoreColors.primary,
        }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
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

function createTransactionNumber(): string {
  return `SALE-${Date.now()}`;
}

const styles = createAdaptiveStyles({
  screen: {
    flex: 1,
    backgroundColor: StoreColors.background,
  },
  body: {
    flex: 1,
    maxWidth: MaxContentWidth,
    width: "100%",
    alignSelf: "center",
    backgroundColor: StoreColors.background,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  searchIcon: {
    color: StoreColors.primary,
    fontSize: 24,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 10,
    color: StoreColors.ink,
    fontSize: 16,
  },
  categoryRow: {
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  categoryChip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  categoryChipSelected: {
    backgroundColor: StoreColors.primary,
    borderColor: StoreColors.primary,
  },
  productListViewport: {
    flex: 1,
  },
  productList: {
    flexGrow: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  customerCard: {
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  customerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  selectedCustomer: {
    gap: 1,
  },
  changeCustomerButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  changeCustomerText: {
    color: StoreColors.primary,
  },
  customerSearchInput: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.background,
    color: StoreColors.ink,
    fontSize: 15,
  },
  customerOptions: {
    maxHeight: 150,
    borderRadius: 10,
  },
  customerOption: {
    minHeight: 48,
    justifyContent: "center",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: StoreColors.line,
  },
  customerHint: {
    color: StoreColors.muted,
    fontSize: 12,
  },
  capacityHint: {
    color: StoreColors.muted,
    paddingHorizontal: 4,
    paddingVertical: 5,
  },
  productCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  productImage: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: StoreColors.background,
  },
  productImagePlaceholder: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: StoreColors.pale,
  },
  productImagePlaceholderText: {
    color: StoreColors.primary,
    fontSize: 20,
  },
  productCopy: {
    flex: 1,
    gap: 2,
  },
  productName: {
    color: StoreColors.ink,
    fontSize: 15,
  },
  muted: {
    color: StoreColors.muted,
  },
  stockLabel: {
    color: StoreColors.primary,
  },
  stockUnavailable: {
    color: StoreColors.red,
  },
  quantityControl: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  quantityButton: {
    width: 40,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.surface,
  },
  quantityButtonText: {
    color: StoreColors.primary,
    fontSize: 20,
  },
  quantityInput: {
    width: 48,
    minHeight: 44,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.background,
    color: StoreColors.ink,
    textAlign: "center",
    fontSize: 15,
  },
  quantityInputError: {
    borderColor: StoreColors.red,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  cartCard: {
    gap: 8,
    marginTop: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.surface,
  },
  sectionTitle: {
    color: StoreColors.ink,
  },
  cartLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
  },
  cartLineName: {
    flex: 1,
    gap: 1,
  },
  cartLineTotal: {
    color: StoreColors.primary,
  },
  checkoutFooter: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === "web" ? 88 : 8,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  discountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  discountLabel: {
    flex: 1,
    color: StoreColors.ink,
  },
  discountInput: {
    minWidth: 96,
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.background,
    color: StoreColors.ink,
    textAlign: "right",
    fontSize: 15,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  summaryAmount: {
    color: StoreColors.ink,
  },
  totalLabel: {
    color: StoreColors.ink,
  },
  totalAmount: {
    color: StoreColors.primary,
    fontSize: 25,
    lineHeight: 32,
  },
  checkoutButton: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: StoreColors.primary,
  },
  checkoutButtonDisabled: {
    opacity: 0.5,
  },
  checkoutButtonText: {
    color: "#FFFFFF",
    textAlign: "center",
  },
  error: {
    color: StoreColors.red,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
  },
  empty: {
    alignItems: "center",
    gap: 6,
    padding: 24,
  },
  retryButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
});
