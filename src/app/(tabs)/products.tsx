import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useColorScheme } from "@/hooks/use-color-scheme";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  LocalizedImage as Image,
  LocalizedPressable as Pressable,
} from "@/components/localized-controls";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
import { useAppAlert } from "@/components/app-language-provider";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";

import { ThemedText as ThemedTextBase } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import {
  BottomTabInset,
  createAdaptiveStyles,
  MaxContentWidth,
  Spacing,
  subscribeToTheme,
  StoreColors,
} from "@/constants/theme";
import { StoreHeader } from "@/components/store-header";
import {
  StoreSkeleton,
  StoreSkeletonOverlay,
} from "@/components/store-skeleton";
import {
  PRODUCT_CATALOG_IMAGES,
  PRODUCT_CATEGORY_ICONS,
  PRODUCT_IMAGE_CATEGORIES,
  resolveProductImageSource,
} from "@/constants/product-images";
import type {
  InventoryMovement,
  MovementType,
} from "@backend/models/InventoryMovement";
import type { Category } from "@backend/models/Category";
import type { Product } from "@backend/models/Product";
import type { ProductWithDetails } from "@backend/models/relationships";
import { routes } from "@backend/routes";

/**
 * Products & Inventory management screen.
 *
 * Lets the store owner:
 *  - browse products with their current stock level
 *  - add / edit / delete products
 *  - record stock movements (IN / OUT / ADJUSTMENT) which also update
 *    the product's inventory atomically
 *  - view the movement history for a product
 *
 * UI uses a fresh mint-and-cream grocery storefront style while keeping
 * product editing and inventory movements available from each product card.
 */

type Tab = "products" | "movements";
type CategoryFilter = "all" | "uncategorized" | number;

let BRAND_PURPLE = StoreColors.primary;
let BRAND_DARK = StoreColors.header;
let BRAND_LAVENDER = StoreColors.pale;
let SURFACE = StoreColors.background;
let INK = StoreColors.ink;
let MUTED = StoreColors.muted;
let LINE = StoreColors.line;
let GREEN = StoreColors.primary;
let GREEN_BG = StoreColors.greenSoft;
let RED = StoreColors.red;
let RED_BG = StoreColors.redSoft;
const SHEET_RADIUS = 28;

subscribeToTheme(() => {
  BRAND_PURPLE = StoreColors.primary;
  BRAND_DARK = StoreColors.header;
  BRAND_LAVENDER = StoreColors.pale;
  SURFACE = StoreColors.background;
  INK = StoreColors.ink;
  MUTED = StoreColors.muted;
  LINE = StoreColors.line;
  GREEN = StoreColors.primary;
  GREEN_BG = StoreColors.greenSoft;
  RED = StoreColors.red;
  RED_BG = StoreColors.redSoft;
});

/**
 * ThemedText that follows the grocery palette regardless of device theme.
 * Inline `style.color` still wins so callers can override per-element.
 */
function ThemedText(
  props: React.ComponentProps<typeof ThemedTextBase>,
) {
  return (
    <ThemedTextBase
      {...props}
      style={[{ color: INK }, props.style]}
    />
  );
}

export default function ProductsScreen() {
  const showAlert = useAppAlert();
  useColorScheme();
  const [tab, setTab] = useState<Tab>("products");
  const [search, setSearch] = useState("");

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Product form modal state
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  // Movement modal state
  const [movementVisible, setMovementVisible] = useState(false);
  const [movementProduct, setMovementProduct] = useState<Product | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [result, categoryResult] = await Promise.all([
        routes.products.list(),
        routes.categories.list(),
      ]);
      if (!result.ok) {
        setError(result.error);
      } else if (!categoryResult.ok) {
        setError(categoryResult.error);
      } else {
        setProducts(result.data);
        setCategories(categoryResult.data);
      }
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

  function openAddForm() {
    setEditing(null);
    setFormVisible(true);
  }

  function openEditForm(product: Product) {
    setEditing(product);
    setFormVisible(true);
  }

  function openMovement(product: Product) {
    setMovementProduct(product);
    setMovementVisible(true);
  }

  function handleDeleteFromForm(product: Product) {
    setFormVisible(false);
    handleDelete(product);
  }

  async function handleDelete(product: Product) {
    showAlert(
      "Delete product",
      `Delete "${product.product_name}"? This also removes its inventory and movement history.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const result = await routes.products.remove(product.id);
            if (!result.ok) {
              showAlert("Error", result.error);
            } else {
              load();
            }
          },
        },
      ],
    );
  }
  return (
    <View style={styles.container}>
      <StoreHeader
        title="Fresh finds, every day"
        subtitle="Keep your shelves ready for the neighborhood."
        count={products.length}
        eyebrow="MyTindahan · STORE INVENTORY"
      />

      <View style={styles.body}>
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <ThemedText style={styles.searchIcon}>⌕</ThemedText>
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search your products"
              placeholderTextColor={MUTED}
              returnKeyType="search"
            />
          </View>
        </View>

        {loading ? (
          <>
            <ProductTabs
              productCount={products.length}
              tab={tab}
              onChange={setTab}
            />
            <StoreSkeleton variant="product-grid" />
          </>
        ) : error ? (
          <>
            <ProductTabs
              productCount={products.length}
              tab={tab}
              onChange={setTab}
            />
            <View style={styles.center}>
              <ThemedText type="small" style={styles.errorText}>
                {error}
              </ThemedText>
              <Pressable onPress={load} style={styles.retryButton}>
                <ThemedText type="linkPrimary">Retry</ThemedText>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.flex}>
            {tab === "products" ? (
              <ProductsList
                products={products.filter((product) => {
                  const matchesSearch = product.product_name
                    .toLowerCase()
                    .includes(search.trim().toLowerCase());
                  const matchesCategory =
                    selectedCategory === "all" ||
                    (selectedCategory === "uncategorized"
                      ? product.category_id == null
                      : product.category_id === selectedCategory);
                  return matchesSearch && matchesCategory;
                })}
                onRefresh={() => {
                  setRefreshing(true);
                  load();
                }}
                refreshing={refreshing}
                productCount={products.length}
                categories={categories}
                selectedCategory={selectedCategory}
                showUncategorized={products.some(
                  (product) => product.category_id == null,
                )}
                onCategoryChange={setSelectedCategory}
                tab={tab}
                onTabChange={setTab}
                onEdit={openEditForm}
                onDelete={handleDelete}
                onMovement={openMovement}
              />
            ) : (
              <MovementsList
                products={products}
                onRefresh={() => {
                  setRefreshing(true);
                  load();
                }}
                refreshing={refreshing}
                productCount={products.length}
                tab={tab}
                onTabChange={setTab}
              />
            )}
            {refreshing ? (
              <StoreSkeletonOverlay
                variant={tab === "products" ? "product-grid" : "list"}
              />
            ) : null}
          </View>
        )}

        {/* Floating add button */}
        {tab === "products" ? (
          <Pressable
            onPress={openAddForm}
            accessibilityLabel="Add product"
            style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
          >
            <ThemedText style={styles.fabText}>+</ThemedText>
          </Pressable>
        ) : null}
      </View>

      <ProductFormModal
        visible={formVisible}
        product={editing}
        onClose={() => setFormVisible(false)}
        onDelete={handleDeleteFromForm}
        onSaved={() => {
          setFormVisible(false);
          load();
        }}
      />

      <MovementModal
        visible={movementVisible}
        product={movementProduct}
        onClose={() => setMovementVisible(false)}
        onRecorded={() => {
          setMovementVisible(false);
          load();
        }}
      />
    </View>
  );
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
      style={[styles.pill, active && styles.pillActive]}
    >
      <ThemedText
        type="smallBold"
        style={{ color: active ? "#FFFFFF" : MUTED, fontSize: 13 }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

function productIllustration(name: string) {
  const product = name.toLowerCase();
  if (/banana/.test(product)) return "🍌";
  if (/apple/.test(product)) return "🍎";
  if (/orange|citrus/.test(product)) return "🍊";
  if (/avocado/.test(product)) return "🥑";
  if (/milk|dairy|cheese/.test(product)) return "🥛";
  if (/bread|bakery/.test(product)) return "🍞";
  if (/tomato/.test(product)) return "🍅";
  if (/vegetable|lettuce|spinach|cabbage/.test(product)) return "🥬";
  if (/drink|juice|water|soda|beverage/.test(product)) return "🧃";
  return "🧺";
}

function ProductsList({
  products,
  onRefresh,
  refreshing,
  productCount,
  categories,
  selectedCategory,
  showUncategorized,
  onCategoryChange,
  tab,
  onTabChange,
  onEdit,
  onDelete,
  onMovement,
}: {
  products: Product[];
  onRefresh: () => void;
  refreshing: boolean;
  productCount: number;
  categories: Category[];
  selectedCategory: CategoryFilter;
  showUncategorized: boolean;
  onCategoryChange: (category: CategoryFilter) => void;
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  onEdit: (p: Product) => void;
  onDelete: (p: Product) => void;
  onMovement: (p: Product) => void;
}) {
  return (
    <FlatList
      data={products}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.listContent}
      columnWrapperStyle={styles.cardRow}
      numColumns={2}
      refreshing={refreshing}
      onRefresh={onRefresh}
      renderItem={({ item }) => (
        <ProductRow
          product={item}
          onEdit={() => onEdit(item)}
          onDelete={() => onDelete(item)}
          onMovement={() => onMovement(item)}
        />
      )}
      ListHeaderComponent={
        <>
          <ProductHero productCount={productCount} />
          <ProductTabs
            productCount={productCount}
            tab={tab}
            onChange={onTabChange}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            accessibilityLabel="Filter products by category"
          >
            <Pressable
              onPress={() => onCategoryChange("all")}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedCategory === "all" }}
              style={[
                styles.chip,
                selectedCategory === "all" && styles.chipActive,
              ]}
            >
              <ThemedText
                type="small"
                style={{
                  color: selectedCategory === "all" ? "#FFFFFF" : MUTED,
                  fontWeight: "600",
                }}
              >
                All
              </ThemedText>
            </Pressable>
            {categories.map((category) => (
              <Pressable
                key={category.id}
                onPress={() => onCategoryChange(category.id)}
                accessibilityRole="button"
                accessibilityState={{
                  selected: selectedCategory === category.id,
                }}
                style={[
                  styles.chip,
                  selectedCategory === category.id && styles.chipActive,
                ]}
              >
                <ThemedText
                  type="small"
                  style={{
                    color:
                      selectedCategory === category.id ? "#FFFFFF" : MUTED,
                    fontWeight: "600",
                  }}
                  translate={false}
                >
                  {category.category_name}
                </ThemedText>
              </Pressable>
            ))}
            {showUncategorized ? (
              <Pressable
                onPress={() => onCategoryChange("uncategorized")}
                accessibilityRole="button"
                accessibilityState={{
                  selected: selectedCategory === "uncategorized",
                }}
                style={[
                  styles.chip,
                  selectedCategory === "uncategorized" && styles.chipActive,
                ]}
              >
                <ThemedText
                  type="small"
                  style={{
                    color:
                      selectedCategory === "uncategorized"
                        ? "#FFFFFF"
                        : MUTED,
                    fontWeight: "600",
                  }}
                >
                  Uncategorized
                </ThemedText>
              </Pressable>
            ) : null}
          </ScrollView>
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            On your shelves
          </ThemedText>
        </>
      }
      ListEmptyComponent={
        <View style={styles.center}>
          <ThemedText type="small" style={{ color: MUTED }}>
            {productCount === 0
              ? "No products yet. Tap the + button to add one."
              : "No products match this search or category."}
          </ThemedText>
        </View>
      }
      ListFooterComponent={<View style={{ height: BottomTabInset + 100 }} />}
    />
  );
}

function ProductHero({ productCount }: { productCount: number }) {
  return (
    <View style={styles.promoCard}>
      <View style={styles.promoCopy}>
        <ThemedText type="smallBold" style={styles.promoKicker}>
          A LITTLE FRESHNESS
        </ThemedText>
        <ThemedText type="smallBold" style={styles.promoTitle}>
          Your shelves,{ "\n" }ready for today.
        </ThemedText>
        <ThemedText type="small" style={styles.promoSubtitle}>
          {productCount} products in your store
        </ThemedText>
      </View>
      <Image
        source={require("@/assets/images/product.png")}
        accessibilityLabel="Store products"
        resizeMode="contain"
        style={styles.promoImage}
      />
    </View>
  );
}

function ProductTabs({
  productCount,
  tab,
  onChange,
}: {
  productCount: number;
  tab: Tab;
  onChange: (tab: Tab) => void;
}) {
  return (
    <View style={styles.pillRow}>
      <PillButton
        label={`Products  ${productCount}`}
        active={tab === "products"}
        onPress={() => onChange("products")}
      />
      <PillButton
        label="Stock history"
        active={tab === "movements"}
        onPress={() => onChange("movements")}
      />
    </View>
  );
}

function ProductRow({
  product,
  onEdit,
  onDelete,
  onMovement,
}: {
  product: Product;
  onEdit: () => void;
  onDelete: () => void;
  onMovement: () => void;
}) {
  const [details, setDetails] = useState<ProductWithDetails | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      routes.products.getDetails(product.id).then((res) => {
        if (active && res.ok) setDetails(res.data);
      });
      return () => {
        active = false;
      };
    }, [product.id]),
  );

  const qty = details?.inventory?.quantity ?? 0;
  const reorder = details?.inventory?.reorder_level ?? 0;
  const isOut = details ? !details.in_stock : false;
  const lowOrOut = details ? isOut || details.low_stock : false;
  const imageSource = resolveProductImageSource(product.image_uri);

  return (
    <View style={styles.productCard}>
      <Pressable
        onPress={onEdit}
        onLongPress={onDelete}
        style={({ pressed }) => pressed && styles.rowPressed}
      >
        <View style={styles.productPhoto}>
          {imageSource ? (
            <Image
              source={imageSource}
              style={styles.productAvatarImg}
              resizeMode="contain"
            />
          ) : (
            <View style={styles.placeholderBasket}>
              <ThemedText style={styles.placeholderProduce}>
                {productIllustration(product.product_name)}
              </ThemedText>
              <ThemedText
                style={styles.placeholderName}
                numberOfLines={1}
                translate={false}>
                {product.product_name}
              </ThemedText>
            </View>
          )}
          <View style={[styles.stockBadge, lowOrOut && styles.stockBadgeLow]}>
            <ThemedText type="smallBold" style={[styles.stockBadgeText, lowOrOut && styles.stockBadgeTextLow]}>
              {details ? (isOut ? "Out of stock" : lowOrOut ? "Low stock" : "In stock") : "Checking"}
            </ThemedText>
          </View>
        </View>

        <View style={styles.cardInfo}>
          <ThemedText
            type="smallBold"
            style={styles.productName}
            numberOfLines={1}
            translate={false}>
            {product.product_name}
          </ThemedText>
          <View style={styles.cardPriceRow}>
            <ThemedText type="smallBold" style={styles.productPrice}>
              ₱{product.selling_price.toFixed(2)}
            </ThemedText>
            <ThemedText type="small" style={styles.unitLabel}>/ {product.unit}</ThemedText>
          </View>
          <ThemedText type="small" style={[styles.stockSummary, lowOrOut && { color: RED }]}>
            {details ? `${qty} available${lowOrOut && !isOut ? ` · Reorder at ${reorder}` : ""}` : "Loading stock…"}
          </ThemedText>
        </View>
      </Pressable>
      <View style={styles.stockActionWrap}>
        <Pressable
          onPress={onMovement}
          hitSlop={6}
          style={({ pressed }) => [styles.stockButton, pressed && styles.pressed]}
        >
          <ThemedText type="smallBold" style={styles.stockButtonText}>Update stock</ThemedText>
          <ThemedText type="smallBold" style={styles.stockButtonPlus}>+</ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

function MovementsList({
  products,
  onRefresh,
  refreshing,
  productCount,
  tab,
  onTabChange,
}: {
  products: Product[];
  onRefresh: () => void;
  refreshing: boolean;
  productCount: number;
  tab: Tab;
  onTabChange: (tab: Tab) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(false);

  const loadMovements = useCallback(async (productId: number) => {
    setLoading(true);
    const res = await routes.inventoryMovements.listByProduct(productId);
    if (res.ok) setMovements(res.data);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (selected != null) loadMovements(selected);
    }, [selected, loadMovements]),
  );

  const visibleMovements = selected == null || loading ? [] : movements;
  return (
    <FlatList
      data={visibleMovements}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.listContent}
      refreshing={refreshing}
      onRefresh={() => {
        onRefresh();
        if (selected != null) loadMovements(selected);
      }}
      ItemSeparatorComponent={() => <View style={styles.divider} />}
      renderItem={({ item }) => <MovementRow movement={item} />}
      ListHeaderComponent={
        <>
          <ProductHero productCount={productCount} />
          <ProductTabs
            productCount={productCount}
            tab={tab}
            onChange={onTabChange}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {products.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => {
                  setSelected(p.id);
                  loadMovements(p.id);
                }}
                style={[styles.chip, selected === p.id && styles.chipActive]}
              >
                <ThemedText
                  type="small"
                  style={{
                    color: selected === p.id ? "#FFFFFF" : MUTED,
                    fontWeight: "600",
                  }}
                  translate={false}
                >
                  {p.product_name}
                </ThemedText>
              </Pressable>
            ))}
          </ScrollView>
        </>
      }
      ListEmptyComponent={
        <View style={styles.center}>
          {selected != null && loading ? (
            <ActivityIndicator color={BRAND_PURPLE} />
          ) : (
            <ThemedText type="small" style={{ color: MUTED }}>
              {selected == null
                ? "Select a product to see its stock movements."
                : "No movements recorded for this product."}
            </ThemedText>
          )}
        </View>
      }
      ListFooterComponent={<View style={{ height: BottomTabInset }} />}
    />
  );
}

function MovementRow({ movement }: { movement: InventoryMovement }) {
  const isIn = movement.movement_type === "IN";
  const isOut = movement.movement_type === "OUT";
  const typeColor = isIn ? GREEN : isOut ? RED : "#8A6D00";
  const typeBg = isIn ? GREEN_BG : isOut ? RED_BG : "#FFF6DB";
  const sign = isIn ? "+" : isOut ? "-" : "=";

  return (
    <View style={styles.row}>
      <View style={[styles.movementIcon, { backgroundColor: typeBg }]}>
        <ThemedText type="smallBold" style={{ color: typeColor, fontSize: 18 }}>
          {sign}
        </ThemedText>
      </View>
      <View style={styles.rowMiddle}>
        <ThemedText type="smallBold" style={{ color: INK }}>
          {movement.movement_type}
        </ThemedText>
        {movement.remarks ? (
          <ThemedText type="small" style={{ color: MUTED }}>
            {movement.remarks}
          </ThemedText>
        ) : null}
        {movement.reference_type ? (
          <ThemedText type="small" style={{ color: MUTED, fontSize: 11 }}>
            Ref: {movement.reference_type}
            {movement.reference_id ? ` #${movement.reference_id}` : ""}
          </ThemedText>
        ) : null}
        <ThemedText type="code" style={{ color: MUTED, fontSize: 11 }}>
          {movement.created_at}
        </ThemedText>
      </View>
      <ThemedText
        type="smallBold"
        style={[styles.productPrice, { color: typeColor }]}
      >
        {sign}
        {movement.quantity}
      </ThemedText>
    </View>
  );
}

function ModalHeader({ title }: { title: string }) {
  return (
    <SafeAreaView edges={["top"]} style={styles.headerSafe}>
      <View style={styles.header}>
        <ThemedText
          type="subtitle"
          style={[styles.headerTitle, { flex: 1 }]}
          numberOfLines={1}
        >
          {title}
        </ThemedText>
      </View>
    </SafeAreaView>
  );
}

function ProductFormModal({
  visible,
  product,
  onClose,
  onSaved,
  onDelete,
}: {
  visible: boolean;
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (p: Product) => void;
}) {
  const showAlert = useAppAlert();
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [unit, setUnit] = useState("pc");
  const [reorder, setReorder] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [catalogVisible, setCatalogVisible] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] =
    useState<(typeof PRODUCT_IMAGE_CATEGORIES)[number]>("All");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initializedFor, setInitializedFor] = useState<number | null>(null);

  // Reset form fields when the modal opens for a specific product.
  const targetId = product?.id ?? -1;
  if (visible && initializedFor !== targetId) {
    setInitializedFor(targetId);
    setName(product?.product_name ?? "");
    setBarcode(product?.barcode ?? "");
    setCostPrice(product ? String(product.cost_price) : "");
    setSellingPrice(product ? String(product.selling_price) : "");
    setUnit(product?.unit ?? "pc");
    setReorder("");
    setImageUri(product?.image_uri ?? null);
    setCatalogVisible(false);
    setCatalogSearch("");
    setCatalogCategory("All");
    setError(null);
  }

  const filteredCatalogImages = PRODUCT_CATALOG_IMAGES.filter((image) => {
    const matchesCategory =
      catalogCategory === "All" || image.category === catalogCategory;
    const matchesSearch = image.name
      .toLowerCase()
      .includes(catalogSearch.trim().toLowerCase());
    return matchesCategory && matchesSearch;
  }).sort(
    (first, second) =>
      first.category.localeCompare(second.category) ||
      first.name.localeCompare(second.name),
  );
  const imageSource = resolveProductImageSource(imageUri);

  async function pickImageFromLibrary() {
    setError(null);
    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showAlert(
        "Permission required",
        "Permission to access your photos is required.",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
    }
  }

  async function takePhoto() {
    setError(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      showAlert(
        "Permission required",
        "Permission to access your camera is required.",
      );
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
    }
  }

  function confirmRemoveImage() {
    showAlert("Remove image", "Remove this product image?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => setImageUri(null),
      },
    ]);
  }

  async function handleSave() {
    setError(null);
    if (!name.trim()) {
      setError("Product name is required");
      return;
    }
    setSaving(true);
    try {
      if (product) {
        const res = await routes.products.update(product.id, {
          product_name: name.trim(),
          barcode: barcode.trim() || null,
          image_uri: imageUri,
          cost_price: parseFloat(costPrice) || 0,
          selling_price: parseFloat(sellingPrice) || 0,
          unit: unit.trim() || "pc",
        });
        if (!res.ok) {
          setError(res.error);
          setSaving(false);
          return;
        }
        // Optionally set reorder level for existing product inventory.
        if (reorder.trim()) {
          const inv = await routes.inventory.getByProduct(product.id);
          if (inv.ok) {
            await routes.inventory.update(inv.data.id, {
              reorder_level: parseFloat(reorder) || 0,
            });
          }
        }
      } else {
        const res = await routes.products.create({
          product_name: name.trim(),
          barcode: barcode.trim() || null,
          image_uri: imageUri,
          cost_price: parseFloat(costPrice) || 0,
          selling_price: parseFloat(sellingPrice) || 0,
          unit: unit.trim() || "pc",
        });
        if (!res.ok) {
          setError(res.error);
          setSaving(false);
          return;
        }
        // Set initial reorder level on the freshly created inventory row.
        if (reorder.trim()) {
          const inv = await routes.inventory.getByProduct(res.data);
          if (inv.ok) {
            await routes.inventory.update(inv.data.id, {
              reorder_level: parseFloat(reorder) || 0,
            });
          }
        }
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.productModalOverlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close product form"
        />
        <SafeAreaView
          style={styles.productModalSafeArea}
          edges={["bottom"]}
        >
          <ThemedView style={styles.productModalSheet}>
            <View style={styles.productModalHandle} />
            <View style={styles.productModalHeader}>
              <ThemedText
                type="subtitle"
                style={[styles.headerTitle, styles.flex]}
                numberOfLines={1}
              >
                {product ? "Edit Product" : "Add Product"}
              </ThemedText>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close product form"
                style={({ pressed }) => [
                  styles.productModalClose,
                  pressed && styles.pressed,
                ]}
              >
                <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                  Close
                </ThemedText>
              </Pressable>
            </View>
            <ScrollView
              style={styles.productModalScroll}
              contentContainerStyle={styles.formContent}
              keyboardShouldPersistTaps="handled"
            >
              <Field label="Product image">
                <View style={styles.imagePickerRow}>
                  <View style={styles.imagePreview}>
                    {imageSource ? (
                      <Image
                        source={imageSource}
                        style={styles.imagePreviewImg}
                        resizeMode="contain"
                      />
                    ) : (
                      <ThemedText style={styles.imagePlaceholder}>📷</ThemedText>
                    )}
                  </View>
                  <View style={styles.imageActions}>
                    <Pressable
                      onPress={takePhoto}
                      style={({ pressed }) => [
                        styles.imageActionButton,
                        pressed && styles.pressed,
                      ]}>
                      <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                        Take photo
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={pickImageFromLibrary}
                      style={({ pressed }) => [
                        styles.imageActionButton,
                        pressed && styles.pressed,
                      ]}>
                      <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                        Upload
                      </ThemedText>
                    </Pressable>
                    {imageUri ? (
                      <Pressable
                        onPress={confirmRemoveImage}
                        style={({ pressed }) => [
                          styles.imageActionButton,
                          pressed && styles.pressed,
                        ]}>
                        <ThemedText type="smallBold" style={{ color: RED }}>
                          Remove
                        </ThemedText>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => setCatalogVisible((shown) => !shown)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.imageActionButton,
                        pressed && styles.pressed,
                      ]}>
                      <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                        {catalogVisible ? "Hide product catalog" : "Choose from catalog"}
                      </ThemedText>
                    </Pressable>
                  </View>
                </View>
                {catalogVisible ? (
                  <View style={styles.catalogPicker}>
                    <TextInput
                      style={inputStyle()}
                      value={catalogSearch}
                      onChangeText={setCatalogSearch}
                      placeholder="Search product images"
                      placeholderTextColor={MUTED}
                      returnKeyType="search"
                    />
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.catalogCategories}>
                      {PRODUCT_IMAGE_CATEGORIES.map((category) => (
                        <Pressable
                          key={category}
                          onPress={() => setCatalogCategory(category)}
                          accessibilityRole="button"
                          accessibilityLabel={`Filter by ${category}`}
                          accessibilityState={{ selected: catalogCategory === category }}
                          style={[
                            styles.catalogCategory,
                            catalogCategory === category && styles.catalogCategorySelected,
                          ]}>
                          <Image
                            source={PRODUCT_CATEGORY_ICONS[category]}
                            style={styles.catalogCategoryIcon}
                            resizeMode="cover"
                          />
                          <ThemedText
                            type="smallBold"
                            numberOfLines={1}
                            style={{
                              color: catalogCategory === category ? "#FFFFFF" : BRAND_PURPLE,
                            }}>
                            {category}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </ScrollView>
                    {filteredCatalogImages.length ? (
                      <View style={styles.catalogGrid}>
                        {filteredCatalogImages.map((image) => {
                          const selected = imageUri === image.id;
                          return (
                            <Pressable
                              key={image.id}
                                onPress={() => {
                                  setImageUri(image.id);
                                  setCatalogVisible(false);
                                }}
                              accessibilityRole="button"
                              accessibilityLabel={`Select ${image.name}`}
                              accessibilityState={{ selected }}
                              style={({ pressed }) => [
                                styles.catalogImageOption,
                                selected && styles.catalogImageOptionSelected,
                                pressed && styles.pressed,
                              ]}>
                              <Image
                                source={image.source}
                                style={styles.catalogImage}
                                resizeMode="contain"
                              />
                              <ThemedText
                                type="small"
                                numberOfLines={2}
                                style={styles.catalogImageName}>
                                {image.name}
                              </ThemedText>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : (
                      <ThemedText type="small" style={styles.catalogEmpty}>
                        No product images match your search.
                      </ThemedText>
                    )}
                  </View>
                ) : null}
              </Field>

              <Field label="Product name">
                <TextInput
                  style={inputStyle()}
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Coca-Cola 1.5L"
                  placeholderTextColor={MUTED}
                />
              </Field>

              <Field label="Barcode">
                <TextInput
                  style={inputStyle()}
                  value={barcode}
                  onChangeText={setBarcode}
                  placeholder="Optional"
                  placeholderTextColor={MUTED}
                  keyboardType="default"
                />
              </Field>

              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <Field label="Cost price">
                    <TextInput
                      style={inputStyle()}
                      value={costPrice}
                      onChangeText={setCostPrice}
                      placeholder="0.00"
                      placeholderTextColor={MUTED}
                      keyboardType="decimal-pad"
                    />
                  </Field>
                </View>
                <View style={styles.flex}>
                  <Field label="Selling price">
                    <TextInput
                      style={inputStyle()}
                      value={sellingPrice}
                      onChangeText={setSellingPrice}
                      placeholder="0.00"
                      placeholderTextColor={MUTED}
                      keyboardType="decimal-pad"
                    />
                  </Field>
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <Field label="Unit">
                    <TextInput
                      style={inputStyle()}
                      value={unit}
                      onChangeText={setUnit}
                      placeholder="pc, bottle, pack..."
                      placeholderTextColor={MUTED}
                    />
                  </Field>
                </View>
                <View style={styles.flex}>
                  <Field label="Reorder level (optional)">
                    <TextInput
                      style={inputStyle()}
                      value={reorder}
                      onChangeText={setReorder}
                      placeholder="e.g. 10"
                      placeholderTextColor={MUTED}
                      keyboardType="decimal-pad"
                    />
                  </Field>
                </View>
              </View>

              {error ? (
                <ThemedText type="small" style={styles.errorText}>
                  {error}
                </ThemedText>
              ) : null}

              {product ? (
                <Pressable
                  onPress={() => onDelete(product)}
                  style={({ pressed }) => [
                    styles.deleteButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText type="smallBold" style={{ color: RED }}>
                    Delete Product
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
                ]}
              >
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
                ]}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                    Save
                  </ThemedText>
                )}
              </Pressable>
            </View>
          </ThemedView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function MovementModal({
  visible,
  product,
  onClose,
  onRecorded,
}: {
  visible: boolean;
  product: Product | null;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const [type, setType] = useState<MovementType>("IN");
  const [quantity, setQuantity] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initializedFor, setInitializedFor] = useState<number | null>(null);
  const [currentQty, setCurrentQty] = useState<number | null>(null);

  const targetId = product?.id ?? -1;
  if (visible && initializedFor !== targetId) {
    setInitializedFor(targetId);
    setType("IN");
    setQuantity("");
    setRemarks("");
    setError(null);
    routes.inventory.getByProduct(product!.id).then((res) => {
      if (res.ok) setCurrentQty(res.data.quantity);
    });
  }

  async function handleRecord() {
    setError(null);
    if (!product) return;
    const qty = parseFloat(quantity);
    if (isNaN(qty) || qty < 0) {
      setError("Enter a valid quantity");
      return;
    }
    setSaving(true);
    try {
      const res = await routes.inventoryMovements.record({
        product_id: product.id,
        movement_type: type,
        quantity: qty,
        remarks: remarks.trim() || null,
        reference_type: "manual",
      });
      if (!res.ok) {
        setError(res.error);
        setSaving(false);
        return;
      }
      onRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const previewQty =
    currentQty != null && !isNaN(parseFloat(quantity))
      ? type === "IN"
        ? currentQty + parseFloat(quantity)
        : type === "OUT"
          ? currentQty - parseFloat(quantity)
          : parseFloat(quantity)
      : currentQty;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <ModalHeader title={`Stock: ${product?.product_name ?? ""}`} />
        <SafeAreaView style={[styles.flex, styles.sheet]} edges={["bottom"]}>
          <ScrollView contentContainerStyle={styles.formContent}>
            <View style={styles.balanceCard}>
              <ThemedText type="small" style={{ color: MUTED }}>
                Current stock
              </ThemedText>
              <ThemedText style={styles.balanceValue}>
                {currentQty ?? "…"}
              </ThemedText>
            </View>

            <Field label="Movement type">
              <View style={styles.typeRow}>
                {(["IN", "OUT", "ADJUSTMENT"] as MovementType[]).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setType(t)}
                    style={[
                      styles.typeButton,
                      type === t && {
                        backgroundColor: BRAND_PURPLE,
                        borderColor: BRAND_PURPLE,
                      },
                    ]}
                  >
                    <ThemedText
                      type="smallBold"
                      style={{ color: type === t ? "#FFFFFF" : BRAND_PURPLE }}
                    >
                      {t}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            </Field>

            <Field
              label={
                type === "ADJUSTMENT" ? "New quantity (absolute)" : "Quantity"
              }
            >
              <TextInput
                style={inputStyle()}
                value={quantity}
                onChangeText={setQuantity}
                placeholder="0"
                placeholderTextColor={MUTED}
                keyboardType="decimal-pad"
              />
            </Field>

            {type !== "ADJUSTMENT" && previewQty != null ? (
              <ThemedText type="small" style={{ color: MUTED }}>
                New stock preview: {previewQty}
              </ThemedText>
            ) : null}

            <Field label="Remarks (optional)">
              <TextInput
                style={inputStyle()}
                value={remarks}
                onChangeText={setRemarks}
                placeholder="e.g. Delivery from supplier"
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
              ]}
            >
              <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handleRecord}
              disabled={saving}
              style={({ pressed }) => [
                styles.footerButton,
                { backgroundColor: BRAND_PURPLE },
                pressed && styles.pressed,
              ]}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ThemedText type="smallBold" style={{ color: "#FFFFFF" }}>
                  Record
                </ThemedText>
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" style={styles.fieldLabel}>
        {label}
      </ThemedText>
      {children}
    </View>
  );
}

function inputStyle() {
  return [styles.input, { color: INK }];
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

  // App bar
  headerSafe: { backgroundColor: BRAND_DARK },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    backgroundColor: BRAND_DARK,
  },
  headerCopy: { flex: 1, gap: 4 },
  eyebrow: { color: GREEN, fontSize: 10, letterSpacing: 1.2 },
  headerSubtitle: { color: MUTED, fontSize: 12 },
  headerSide: { alignItems: "center" },
  headerTitle: {
    color: INK,
    fontSize: 23,
    fontWeight: "800",
  },
  countBadge: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#315548",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  countBadgeText: { color: GREEN, fontSize: 17, fontWeight: "800" },
  countLabel: { color: MUTED, fontSize: 10 },

  // Search + pills
  searchWrap: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: LINE,
    paddingLeft: 15,
    paddingRight: 7,
    shadowColor: "#315548",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  searchIcon: { fontSize: 25, lineHeight: 28, marginRight: 8, color: GREEN },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    color: INK,
    fontSize: 14,
  },
  promoCard: {
    minHeight: 114,
    marginHorizontal: 18,
    marginTop: 5,
    paddingHorizontal: 17,
    paddingVertical: 14,
    borderRadius: 20,
    backgroundColor: "#DDF2E8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    overflow: "hidden",
  },
  promoCopy: { flex: 1, gap: 4 },
  promoKicker: { color: GREEN, fontSize: 9, letterSpacing: 1 },
  promoTitle: { color: INK, fontSize: 17, lineHeight: 21, fontWeight: "800" },
  promoSubtitle: { color: MUTED, fontSize: 11 },
  promoImage: {
    width: 88,
    height: 88,
    marginRight: 2,
    borderRadius: 16,
  },
  pillRow: {
    flexDirection: "row",
    gap: 9,
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  pill: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: "#F0EEE6",
  },
  pillActive: { backgroundColor: GREEN },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.four,
    gap: Spacing.two,
  },
  errorText: { color: RED, textAlign: "center" },
  retryButton: { paddingVertical: Spacing.one },

  // List rows
  listContent: { paddingHorizontal: 12, paddingTop: 2 },
  cardRow: { gap: 10, marginBottom: 10 },
  sectionTitle: { color: INK, fontSize: 16, marginHorizontal: 4, marginBottom: 10 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: LINE },
  productCard: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    borderRadius: 19,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: "#FFFFFF",
    shadowColor: "#284A3F",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  productPhoto: {
    aspectRatio: 1.18,
    backgroundColor: "#EDF5EA",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  placeholderBasket: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  placeholderProduce: { fontSize: 52 },
  placeholderName: { maxWidth: "90%", color: GREEN, fontSize: 10, fontWeight: "700", textAlign: "center" },
  stockBadge: {
    position: "absolute",
    top: 9,
    left: 9,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: GREEN_BG,
  },
  stockBadgeLow: { backgroundColor: RED_BG },
  stockBadgeText: { color: GREEN, fontSize: 9 },
  stockBadgeTextLow: { color: RED },
  cardInfo: { padding: 11, gap: 5 },
  stockActionWrap: { paddingHorizontal: 11, paddingBottom: 11 },
  cardPriceRow: { flexDirection: "row", alignItems: "baseline", gap: 4 },
  unitLabel: { color: MUTED, fontSize: 10 },
  stockSummary: { color: MUTED, fontSize: 10 },
  stockButton: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: GREEN,
  },
  stockButtonText: { color: "#FFFFFF", fontSize: 10 },
  stockButtonPlus: { color: "#FFFFFF", fontSize: 16, lineHeight: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
  },
  rowPressed: { opacity: 0.82 },
  rowMiddle: { flex: 1, gap: 3 },
  rowRight: { alignItems: "flex-end", gap: 6 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  productAvatar: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: BRAND_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  productAvatarImg: { width: "100%", height: "100%" },
  productAvatarText: { color: BRAND_PURPLE, fontWeight: "800" },
  productName: { color: INK, fontSize: 13, minHeight: 18 },
  productPrice: { color: INK, fontSize: 16, fontWeight: "800" },
  chevron: { color: "#A79FBA", fontSize: 24, lineHeight: 24 },
  stockPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: BRAND_LAVENDER,
  },
  stockPillText: { color: BRAND_PURPLE, fontSize: 11 },
  movementIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },

  // FAB
  fab: {
    position: "absolute",
    right: 20,
    bottom: BottomTabInset + 16,
    width: 58,
    height: 58,
    borderRadius: 22,
    backgroundColor: GREEN,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: GREEN,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  fabText: { color: "#FFFFFF", fontSize: 30, lineHeight: 36, fontWeight: "400" },

  pressed: { opacity: 0.6 },

  // Movement product chips
  chips: { paddingHorizontal: 16, gap: 8, paddingBottom: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "#F0EEE6",
  },
  chipActive: { backgroundColor: BRAND_PURPLE },

  // Modals
  productModalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(18, 35, 29, 0.48)",
  },
  productModalSafeArea: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  productModalSheet: {
    width: "100%",
    maxWidth: MaxContentWidth,
    height: "92%",
    maxHeight: "92%",
    paddingTop: 10,
    overflow: "hidden",
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    backgroundColor: SURFACE,
  },
  productModalHandle: {
    width: 42,
    height: 4,
    alignSelf: "center",
    marginBottom: 12,
    borderRadius: 2,
    backgroundColor: LINE,
  },
  productModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  productModalClose: {
    minWidth: 58,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#F0EEE6",
  },
  productModalScroll: { flex: 1 },
  formContent: { padding: 20, gap: 12 },
  twoCol: { flexDirection: "row", gap: 12 },
  imagePickerRow: { flexDirection: "row", gap: 14, alignItems: "center" },
  imagePreview: {
    width: 112,
    height: 112,
    borderRadius: 16,
    backgroundColor: BRAND_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  imagePreviewImg: { width: "100%", height: "100%" },
  imagePlaceholder: { fontSize: 30 },
  imageActions: { flex: 1, gap: 8 },
  imageActionButton: {
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D7E8DE",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  catalogPicker: { gap: 10, marginTop: 12 },
  catalogCategories: { gap: 8, paddingVertical: 2 },
  catalogCategory: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: StoreColors.pale,
  },
  catalogCategoryIcon: { width: 30, height: 30, borderRadius: 8 },
  catalogCategorySelected: { backgroundColor: BRAND_PURPLE },
  catalogGrid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  catalogImageOption: {
    width: "48%",
    minWidth: 0,
    alignItems: "center",
    padding: 5,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
  },
  catalogImageOptionSelected: {
    borderColor: GREEN,
    borderWidth: 2,
  },
  catalogImage: {
    width: "100%",
    height: 128,
    borderRadius: 9,
    backgroundColor: BRAND_LAVENDER,
  },
  catalogImageName: {
    width: "100%",
    minHeight: 34,
    color: INK,
    textAlign: "center",
    marginTop: 5,
  },
  catalogEmpty: { color: MUTED, textAlign: "center", paddingVertical: 18 },
  field: { gap: 6 },
  fieldLabel: { color: INK, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: LINE,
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
});
