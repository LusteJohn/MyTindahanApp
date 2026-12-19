import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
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

type BuyStep = 1 | 2 | 3;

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
  const [step, setStep] = useState<BuyStep>(1);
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
      );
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
      setSelectedCustomerId(null);
      setCustomerSearch("");
      setSearch("");
      setStep(1);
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
          <StepProgress step={step} compact={step === 2} />
          {step === 1 ? (
            <>
              <View style={styles.stepIntro}>
                <ThemedText type="smallBold" style={styles.sectionTitle}>
                  Step 1 · Select customer
                </ThemedText>
                <ThemedText type="small" style={styles.muted}>
                  Choose who is making this purchase.
                </ThemedText>
              </View>
              <View style={styles.searchBox}>
                <ThemedText style={styles.searchIcon}>⌕</ThemedText>
                <TextInput
                  style={styles.searchInput}
                  value={customerSearch}
                  onChangeText={setCustomerSearch}
                  placeholder="Search customers by name, code, or phone"
                  accessibilityLabel="Search customers by name, code, or phone"
                  placeholderTextColor={StoreColors.muted}
                />
              </View>
              <FlatList
                data={matchingCustomers}
                keyExtractor={(customer) => String(customer.id)}
                style={styles.stepList}
                contentContainerStyle={styles.productList}
                refreshing={refreshing}
                onRefresh={() => void load(true)}
                ListEmptyComponent={
                  <View style={styles.empty}>
                    <ThemedText type="smallBold" style={styles.productName}>
                      {customers.length === 0
                        ? "No active customers available. Add a customer first."
                        : "No customers match your search."}
                    </ThemedText>
                  </View>
                }
                renderItem={({ item }) => (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: selectedCustomerId === item.id,
                    }}
                    onPress={() => {
                      setSelectedCustomerId(item.id);
                      setError(null);
                    }}
                    style={[
                      styles.customerOption,
                      selectedCustomerId === item.id &&
                        styles.customerOptionSelected,
                    ]}>
                    <View style={styles.customerOptionCopy}>
                      <ThemedText
                        type="smallBold"
                        style={styles.productName}
                        translate={false}>
                        {item.first_name} {item.last_name}
                      </ThemedText>
                      <ThemedText
                        type="small"
                        style={styles.muted}
                        translate={false}>
                        {item.customer_code}
                        {item.contact_number ? ` · ${item.contact_number}` : ""}
                      </ThemedText>
                    </View>
                    <ThemedText type="smallBold" style={styles.selectionMark}>
                      {selectedCustomerId === item.id ? "✓" : "○"}
                    </ThemedText>
                  </Pressable>
                )}
              />
              <SafeAreaView style={styles.stepFooter} edges={["bottom"]}>
                {error ? (
                  <ThemedText type="small" style={styles.error}>
                    {error}
                  </ThemedText>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={selectedCustomerId == null}
                  onPress={() => {
                    if (selectedCustomerId == null) {
                      setError("Select a customer before continuing.");
                      return;
                    }
                    setError(null);
                    setStep(2);
                  }}
                  style={[
                    styles.checkoutButton,
                    selectedCustomerId == null &&
                      styles.checkoutButtonDisabled,
                  ]}>
                  <ThemedText type="smallBold" style={styles.checkoutButtonText}>
                    Continue to products
                  </ThemedText>
                </Pressable>
              </SafeAreaView>
            </>
          ) : step === 2 ? (
            <>
              <View style={[styles.stepIntro, styles.stepIntroCompact]}>
                <View style={styles.customerHeader}>
                  <View style={styles.customerOptionCopy}>
                    <ThemedText type="smallBold" style={styles.sectionTitle}>
                      Step 2 · Products
                    </ThemedText>
                    <ThemedText type="small" style={styles.muted} numberOfLines={1} translate={false}>
                      {selectedCustomer
                        ? `${selectedCustomer.first_name} ${selectedCustomer.last_name}`
                        : ""}
                    </ThemedText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setStep(1)}
                    style={styles.changeCustomerButtonCompact}>
                    <ThemedText
                      type="smallBold"
                      style={styles.changeCustomerText}>
                      Change customer
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
              <View style={[styles.searchBox, styles.searchBoxCompact]}>
                <ThemedText style={styles.searchIcon}>⌕</ThemedText>
                <TextInput
                  style={[styles.searchInput, styles.searchInputCompact]}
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
                  contentContainerStyle={[
                    styles.categoryRow,
                    styles.categoryRowCompact,
                  ]}>
                  <CategoryChip
                    label="All categories"
                    selected={activeCategoryId === null}
                    onPress={() => setActiveCategoryId(null)}
                    compact
                  />
                  {categories.map((category) => (
                    <CategoryChip
                      key={category.id}
                      label={category.category_name}
                      selected={activeCategoryId === category.id}
                      onPress={() => setActiveCategoryId(category.id)}
                      compact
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
                ListEmptyComponent={
                  <View style={styles.empty}>
                    <ThemedText type="smallBold" style={styles.productName}>
                      {products.length === 0
                        ? "No active products available."
                        : "No products match your search."}
                    </ThemedText>
                  </View>
                }
                renderItem={({ item }) => (
                  <ProductSelectionRow
                    product={item}
                    stock={stockByProduct.get(item.id) ?? 0}
                    quantityInput={quantities[item.id] ?? ""}
                    onQuantityChange={(value) =>
                      changeQuantity(item.id, value)
                    }
                    onAdjust={(change) => adjustQuantity(item, change)}
                  />
                )}
                ListFooterComponent={cartSummary ?? undefined}
              />
              <SafeAreaView style={styles.stepFooter} edges={["bottom"]}>
                <View style={styles.summaryRow}>
                  <ThemedText type="small" style={styles.muted}>
                    {cartLines.length} products · {formatQuantity(selectedQuantity)} items
                  </ThemedText>
                  <ThemedText type="smallBold" style={styles.summaryAmount}>
                    {formatPeso(subtotal)}
                  </ThemedText>
                </View>
                {error ? (
                  <ThemedText type="small" style={styles.error}>
                    {error}
                  </ThemedText>
                ) : null}
                <View style={styles.footerButtonRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setStep(1)}
                    style={[styles.checkoutButton, styles.secondaryButton]}>
                    <ThemedText
                      type="smallBold"
                      style={styles.secondaryButtonText}>
                      Back
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={cartLines.length === 0 || hasStockIssue || hasInvalidQuantity}
                    onPress={() => {
                      setError(null);
                      setStep(3);
                    }}
                    style={[
                      styles.checkoutButton,
                      styles.footerButtonPrimary,
                      (cartLines.length === 0 ||
                        hasStockIssue ||
                        hasInvalidQuantity) &&
                        styles.checkoutButtonDisabled,
                    ]}>
                    <ThemedText type="smallBold" style={styles.checkoutButtonText}>
                      Review purchase
                    </ThemedText>
                  </Pressable>
                </View>
              </SafeAreaView>
            </>
          ) : (
            <>
              <ScrollView
                style={styles.reviewScroll}
                contentContainerStyle={styles.reviewContent}
                keyboardShouldPersistTaps="handled">
                <ThemedText type="smallBold" style={styles.sectionTitle}>
                  Step 3 · Review purchase
                </ThemedText>
                <View style={styles.reviewCard}>
                  <View style={styles.customerHeader}>
                    <ThemedText type="smallBold" style={styles.productName}>
                      Customer
                    </ThemedText>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setStep(1)}
                      style={styles.changeCustomerButton}>
                      <ThemedText
                        type="smallBold"
                        style={styles.changeCustomerText}>
                        Change
                      </ThemedText>
                    </Pressable>
                  </View>
                  <ThemedText
                    type="smallBold"
                    style={styles.productName}
                    translate={false}>
                    {selectedCustomer
                      ? `${selectedCustomer.first_name} ${selectedCustomer.last_name}`
                      : "Select a customer"}
                  </ThemedText>
                  {selectedCustomer?.contact_number ? (
                    <ThemedText
                      type="small"
                      style={styles.muted}
                      translate={false}>
                      {selectedCustomer.contact_number}
                    </ThemedText>
                  ) : null}
                </View>
                <View style={styles.reviewCard}>
                  <View style={styles.customerHeader}>
                    <ThemedText type="smallBold" style={styles.productName}>
                      Products · {cartLines.length}
                    </ThemedText>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setStep(2)}
                      style={styles.changeCustomerButton}>
                      <ThemedText
                        type="smallBold"
                        style={styles.changeCustomerText}>
                        Edit items
                      </ThemedText>
                    </Pressable>
                  </View>
                  {cartLines.map((line) => (
                    <View key={line.product.id} style={styles.reviewLine}>
                      <View style={styles.cartLineName}>
                        <ThemedText
                          type="smallBold"
                          style={styles.productName}
                          translate={false}>
                          {line.product.product_name}
                        </ThemedText>
                        <ThemedText type="small" style={styles.muted}>
                          {formatQuantity(line.quantity)} ×{" "}
                          {formatPeso(line.product.selling_price)} · stock{" "}
                          {formatQuantity(
                            stockByProduct.get(line.product.id) ?? 0,
                          )}{" "}
                          →{" "}
                          {formatQuantity(
                            (stockByProduct.get(line.product.id) ?? 0) -
                              line.quantity,
                          )}{" "}
                          {line.product.unit}
                        </ThemedText>
                      </View>
                      <ThemedText type="smallBold" style={styles.cartLineTotal}>
                        {formatPeso(line.subtotal)}
                      </ThemedText>
                    </View>
                  ))}
                </View>
                <View style={styles.reviewCard}>
                  <ThemedText type="smallBold" style={styles.productName}>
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
                  <View style={styles.reviewSummaryRow}>
                    <ThemedText type="small" style={styles.muted}>
                      Subtotal
                    </ThemedText>
                    <ThemedText type="smallBold" style={styles.summaryAmount}>
                      {formatPeso(subtotal)}
                    </ThemedText>
                  </View>
                  {discount > 0 && Number.isFinite(discount) ? (
                    <View style={styles.reviewSummaryRow}>
                      <ThemedText type="small" style={styles.muted}>
                        Discount
                      </ThemedText>
                      <ThemedText type="smallBold" style={styles.summaryAmount}>
                        −{formatPeso(discount)}
                      </ThemedText>
                    </View>
                  ) : null}
                  <View style={[styles.reviewSummaryRow, styles.reviewTotalRow]}>
                    <ThemedText type="smallBold" style={styles.totalLabel}>
                      Total due
                    </ThemedText>
                    <ThemedText type="subtitle" style={styles.totalAmount}>
                      {formatPeso(total)}
                    </ThemedText>
                  </View>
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
              </ScrollView>
              <SafeAreaView style={styles.stepFooter} edges={["bottom"]}>
                <View style={styles.footerButtonRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setStep(2)}
                    style={[styles.checkoutButton, styles.secondaryButton]}>
                    <ThemedText
                      type="smallBold"
                      style={styles.secondaryButtonText}>
                      Edit products
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={
                      saving ||
                      selectedCustomerId == null ||
                      cartLines.length === 0 ||
                      hasStockIssue ||
                      hasInvalidQuantity ||
                      !discountIsValid
                    }
                    onPress={() => void checkout(createTransactionNumber())}
                    style={[
                      styles.checkoutButton,
                      styles.footerButtonPrimary,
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
                      <ThemedText
                        type="smallBold"
                        style={styles.checkoutButtonText}>
                        Confirm purchase
                      </ThemedText>
                    )}
                  </Pressable>
                </View>
              </SafeAreaView>
            </>
          )}
        </View>
      )}
    </View>
  );
}

function StepProgress({
  step,
  compact = false,
}: {
  step: BuyStep;
  compact?: boolean;
}) {
  const steps = [
    { number: 1, title: "Customer" },
    { number: 2, title: "Products" },
    { number: 3, title: "Review" },
  ] as const;

  return (
    <View
      style={[
        styles.stepProgress,
        compact && styles.stepProgressCompact,
      ]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: 3, now: step }}>
      {steps.map((entry, index) => {
        const complete = step > entry.number;
        const active = step === entry.number;
        return (
          <View key={entry.number} style={styles.stepProgressItem}>
            <View
              style={[
                styles.stepProgressNumber,
                compact && styles.stepProgressNumberCompact,
                (active || complete) && styles.stepProgressNumberActive,
              ]}>
              <ThemedText
                type="smallBold"
                style={[
                  styles.stepProgressNumberText,
                  (active || complete) && styles.stepProgressNumberTextActive,
                ]}>
                {complete ? "✓" : entry.number}
              </ThemedText>
            </View>
            <ThemedText
              type="small"
              style={[
                styles.stepProgressLabel,
                active && styles.stepProgressLabelActive,
              ]}>
              {entry.title}
            </ThemedText>
            {index < steps.length - 1 ? (
              <View
                style={[
                  styles.stepProgressLine,
                  complete && styles.stepProgressLineActive,
                ]}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function ProductSelectionRow({
  product,
  stock,
  quantityInput,
  onQuantityChange,
  onAdjust,
}: {
  product: Product;
  stock: number;
  quantityInput: string;
  onQuantityChange: (value: string) => void;
  onAdjust: (change: number) => void;
}) {
  const { language } = useAppLanguage();
  const quantity = Number(quantityInput || 0);
  const isSelected = Number.isFinite(quantity) && quantity > 0;
  const overStock = isSelected && quantity > stock;
  const imageSource = resolveProductImageSource(product.image_uri);

  return (
    <View style={[styles.productCard, styles.productCardCompact]}>
      {imageSource ? (
        <Image
          source={imageSource}
          accessibilityLabel={`${product.product_name} image`}
          resizeMode="contain"
          style={[styles.productImage, styles.productImageCompact]}
        />
      ) : (
        <View
          style={[
            styles.productImagePlaceholder,
            styles.productImageCompact,
          ]}>
          <ThemedText
            type="smallBold"
            style={styles.productImagePlaceholderText}
            translate={false}>
            {product.product_name.charAt(0).toUpperCase()}
          </ThemedText>
        </View>
      )}
      <View style={styles.productCopy}>
        <ThemedText
          type="smallBold"
          numberOfLines={2}
          style={styles.productName}
          translate={false}>
          {product.product_name}
        </ThemedText>
        <ThemedText type="small" style={styles.muted}>
          {formatPeso(product.selling_price)} / {product.unit}
        </ThemedText>
        <ThemedText
          type="smallBold"
          style={[
            styles.stockLabel,
            stock <= 0 && styles.stockUnavailable,
          ]}>
          {translateText("Available", language)}: {formatQuantity(stock)}{" "}
          {product.unit}
        </ThemedText>
        {overStock ? (
          <ThemedText type="smallBold" style={styles.error}>
            {translateText("Capacity reached", language)} ·{" "}
            {translateText("Available", language)} {formatQuantity(stock)}
          </ThemedText>
        ) : null}
      </View>
      <View style={styles.quantityControl}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove one ${product.product_name}`}
          accessibilityState={{ disabled: !isSelected || stock <= 0 }}
          disabled={!isSelected || stock <= 0}
          onPress={() => onAdjust(-1)}
          style={[
            styles.quantityButton,
            (!isSelected || stock <= 0) && styles.buttonDisabled,
          ]}>
          <ThemedText type="smallBold" style={styles.quantityButtonText}>
            −
          </ThemedText>
        </Pressable>
        <TextInput
          accessibilityLabel={`${product.product_name} quantity`}
          value={quantityInput}
          onChangeText={onQuantityChange}
          keyboardType="decimal-pad"
          maxLength={10}
          placeholder="0"
          placeholderTextColor={StoreColors.muted}
          style={[
            styles.quantityInput,
            overStock && styles.quantityInputError,
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add one ${product.product_name}`}
          accessibilityState={{ disabled: stock <= 0 || quantity >= stock }}
          disabled={stock <= 0 || quantity >= stock}
          onPress={() => onAdjust(1)}
          style={[
            styles.quantityButton,
            (stock <= 0 || quantity >= stock) && styles.buttonDisabled,
          ]}>
          <ThemedText type="smallBold" style={styles.quantityButtonText}>
            +
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

function CategoryChip({
  label,
  selected,
  onPress,
  compact = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.categoryChip,
        compact && styles.categoryChipCompact,
        selected && styles.categoryChipSelected,
      ]}>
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
  stepProgress: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: StoreColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: StoreColors.line,
  },
  stepProgressCompact: {
    paddingVertical: 5,
  },
  stepProgressItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepProgressNumber: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.background,
  },
  stepProgressNumberCompact: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  stepProgressNumberActive: {
    borderColor: StoreColors.primary,
    backgroundColor: StoreColors.primary,
  },
  stepProgressNumberText: {
    color: StoreColors.muted,
    fontSize: 12,
  },
  stepProgressNumberTextActive: {
    color: "#FFFFFF",
  },
  stepProgressLabel: {
    color: StoreColors.muted,
    fontSize: 12,
  },
  stepProgressLabelActive: {
    color: StoreColors.primary,
    fontWeight: "700",
  },
  stepProgressLine: {
    flex: 1,
    height: 1,
    marginHorizontal: 3,
    backgroundColor: StoreColors.line,
  },
  stepProgressLineActive: {
    backgroundColor: StoreColors.primary,
  },
  stepIntro: {
    gap: 3,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  stepIntroCompact: {
    gap: 0,
    paddingTop: 5,
  },
  stepList: {
    flex: 1,
  },
  categoryRow: {
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  categoryRowCompact: {
    gap: 6,
    paddingBottom: 4,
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
  categoryChipCompact: {
    minHeight: 40,
    paddingHorizontal: 11,
  },
  searchBoxCompact: {
    marginTop: 5,
    marginBottom: 4,
    borderRadius: 13,
  },
  searchInputCompact: {
    minHeight: 44,
    paddingVertical: 6,
  },
  productListViewport: {
    flex: 1,
    minHeight: 140,
  },
  productList: {
    flexGrow: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  customerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  changeCustomerButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  changeCustomerButtonCompact: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  changeCustomerText: {
    color: StoreColors.primary,
  },
  customerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  customerOptionSelected: {
    borderColor: StoreColors.primary,
    backgroundColor: StoreColors.pale,
  },
  customerOptionCopy: {
    flex: 1,
    gap: 2,
  },
  selectionMark: {
    color: StoreColors.primary,
    fontSize: 18,
  },
  customerHint: {
    color: StoreColors.muted,
    fontSize: 12,
  },
  stepFooter: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  footerButtonRow: {
    flexDirection: "row",
    gap: 10,
  },
  footerButtonPrimary: {
    flex: 1,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: StoreColors.outline,
    backgroundColor: StoreColors.surface,
  },
  secondaryButtonText: {
    color: StoreColors.primary,
  },
  reviewScroll: {
    flex: 1,
  },
  reviewContent: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  reviewCard: {
    gap: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  reviewLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
  },
  reviewSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  reviewTotalRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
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
  productCardCompact: {
    gap: 8,
    padding: 8,
  },
  productImage: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: StoreColors.background,
  },
  productImageCompact: {
    width: 44,
    height: 44,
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
