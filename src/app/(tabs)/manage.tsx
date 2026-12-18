import { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
import { useAppAlert } from "@/components/app-language-provider";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "@/hooks/use-color-scheme";

import { ThemedText } from "@/components/themed-text";
import {
  StoreSkeleton,
  StoreSkeletonOverlay,
} from "@/components/store-skeleton";
import { ThemedView } from "@/components/themed-view";
import {
  BottomTabInset,
  createAdaptiveStyles,
  MaxContentWidth,
  subscribeToTheme,
  StoreColors,
} from "@/constants/theme";
import { StoreHeader } from "@/components/store-header";
import type { Category } from "@backend/models/Category";
import type { Customer } from "@backend/models/Customer";
import type { Product } from "@backend/models/Product";
import type { PurchaseOrder } from "@backend/models/PurchaseOrder";
import type { PurchaseOrderItem } from "@backend/models/PurchaseOrderItem";
import type { Sale } from "@backend/models/Sale";
import type { SaleItem } from "@backend/models/SaleItem";
import type { Supplier } from "@backend/models/Supplier";
import type { SafeUser } from "@backend/controllers/userController";
import type { SaleItemInput } from "@backend/services/saleService";
import { routes } from "@backend/routes";

type Section = "categories" | "suppliers" | "orders" | "sales" | "users";
type FormSection = Exclude<Section, "sales">;
type Values = Record<string, string>;

type FieldConfig = {
  key: string;
  label: string;
  placeholder?: string;
  keyboardType?: "default" | "decimal-pad" | "phone-pad";
  options?: string[];
};

const SECTIONS: { id: Section; label: string }[] = [
  { id: "categories", label: "Categories" },
  { id: "suppliers", label: "Suppliers" },
  { id: "orders", label: "Orders" },
  { id: "sales", label: "Sales" },
  { id: "users", label: "Staff" },
];

const FIELD_CONFIG: Record<FormSection, FieldConfig[]> = {
  categories: [
    { key: "category_name", label: "Category name", placeholder: "e.g. Snacks" },
    { key: "description", label: "Description", placeholder: "Optional" },
    { key: "status", label: "Status", options: ["active", "inactive"] },
  ],
  suppliers: [
    { key: "supplier_name", label: "Supplier name" },
    { key: "contact_number", label: "Contact number", keyboardType: "phone-pad" },
    { key: "email", label: "Email address", keyboardType: "default" },
    { key: "address", label: "Address" },
    { key: "status", label: "Status", options: ["active", "inactive"] },
  ],
  orders: [
    { key: "order_number", label: "Order number", placeholder: "e.g. PO-001" },
    { key: "supplier_id", label: "Supplier", options: [] },
    { key: "order_date", label: "Order date (ISO)", placeholder: "YYYY-MM-DD" },
    { key: "status", label: "Status", options: ["pending", "ordered", "received", "cancelled"] },
    { key: "remarks", label: "Notes", placeholder: "Optional" },
  ],
  users: [
    { key: "name", label: "Full name" },
    { key: "username", label: "Username" },
    { key: "password", label: "Password" },
    { key: "role", label: "Role", options: ["owner", "admin", "staff"] },
  ],
};

let BRAND_PURPLE = StoreColors.primary;
let BRAND_DARK = StoreColors.header;
let BRAND_LAVENDER = StoreColors.pale;
let SURFACE = StoreColors.background;
let INK = StoreColors.ink;
let MUTED = StoreColors.muted;
let LINE = StoreColors.line;
let RED = StoreColors.red;
const SHEET_RADIUS = 28;

subscribeToTheme(() => {
  BRAND_PURPLE = StoreColors.primary;
  BRAND_DARK = StoreColors.header;
  BRAND_LAVENDER = StoreColors.pale;
  SURFACE = StoreColors.background;
  INK = StoreColors.ink;
  MUTED = StoreColors.muted;
  LINE = StoreColors.line;
  RED = StoreColors.red;
});

const emptyValues: Record<FormSection, Values> = {
  categories: { category_name: "", description: "", status: "active" },
  suppliers: {
    supplier_name: "",
    contact_number: "",
    email: "",
    address: "",
    status: "active",
  },
  orders: {
    order_number: "",
    supplier_id: "",
    order_date: new Date().toISOString().slice(0, 10),
    status: "pending",
    remarks: "",
  },
  users: { name: "", username: "", password: "", role: "staff" },
};

export default function ManageScreen() {
  const showAlert = useAppAlert();
  useColorScheme();
  const { section: requestedSection } = useLocalSearchParams<{
    section?: string;
  }>();
  const initialSection = Array.isArray(requestedSection)
    ? requestedSection[0]
    : requestedSection;
  const [section, setSection] = useState<Section>(
    initialSection === "sales" ? "sales" : "categories",
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [orderItems, setOrderItems] = useState<PurchaseOrderItem[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formSection, setFormSection] = useState<FormSection | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [values, setValues] = useState<Values>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [itemOrderId, setItemOrderId] = useState<number | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [itemQuantity, setItemQuantity] = useState("");
  const [itemCost, setItemCost] = useState("");
  const [saleFormVisible, setSaleFormVisible] = useState(false);
  const [saleNumber, setSaleNumber] = useState("");
  const [saleType, setSaleType] = useState<"CASH" | "CREDIT">("CASH");
  const [salePaymentStatus, setSalePaymentStatus] = useState<"UNPAID" | "PARTIAL" | "PAID">("PAID");
  const [saleDiscount, setSaleDiscount] = useState("0");
  const [saleRemarks, setSaleRemarks] = useState("");
  const [saleProductId, setSaleProductId] = useState<number | null>(null);
  const [saleQuantity, setSaleQuantity] = useState("1");
  const [saleUnitPrice, setSaleUnitPrice] = useState("");
  const [saleDraftItems, setSaleDraftItems] = useState<SaleItemInput[]>([]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [categoryRes, supplierRes, orderRes, orderItemRes, saleRes, saleItemRes, userRes, productRes, customerRes] =
        await Promise.all([
          routes.categories.list(),
          routes.suppliers.list(),
          routes.purchaseOrders.list(),
          routes.purchaseOrderItems.list(),
          routes.sales.list(),
          routes.saleItems.list(),
          routes.users.list(),
          routes.products.list(),
          routes.customers.list(),
        ]);
      const failed = [
        categoryRes,
        supplierRes,
        orderRes,
        orderItemRes,
        saleRes,
        saleItemRes,
        userRes,
        productRes,
        customerRes,
      ].find((result) => !result.ok);
      if (failed && !failed.ok) throw new Error(failed.error);
      if (categoryRes.ok) setCategories(categoryRes.data);
      if (supplierRes.ok) setSuppliers(supplierRes.data);
      if (orderRes.ok) setOrders(orderRes.data);
      if (orderItemRes.ok) setOrderItems(orderItemRes.data);
      if (saleRes.ok) setSales(saleRes.data);
      if (saleItemRes.ok) setSaleItems(saleItemRes.data);
      if (userRes.ok) setUsers(userRes.data);
      if (productRes.ok) setProducts(productRes.data);
      if (customerRes.ok) setCustomers(customerRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (initialSection === "sales") setSection("sales");
      load();
    }, [initialSection, load]),
  );

  function startCreate(target: FormSection) {
    setFormSection(target);
    setEditingId(null);
    setValues({ ...emptyValues[target] });
    setFormError(null);
  }

  function startEdit(target: FormSection, id: number, next: Values) {
    setFormSection(target);
    setEditingId(id);
    setValues({ ...emptyValues[target], ...next });
    setFormError(null);
  }

  function editCategory(item: Category) {
    startEdit("categories", item.id, {
      category_name: item.category_name,
      description: item.description ?? "",
      status: item.status,
    });
  }

  function editSupplier(item: Supplier) {
    startEdit("suppliers", item.id, {
      supplier_name: item.supplier_name,
      contact_number: item.contact_number ?? "",
      email: item.email ?? "",
      address: item.address ?? "",
      status: item.status,
    });
  }

  function editOrder(item: PurchaseOrder) {
    startEdit("orders", item.id, {
      order_number: item.order_number,
      supplier_id: item.supplier_id == null ? "" : String(item.supplier_id),
      order_date: item.order_date.slice(0, 10),
      status: item.status,
      remarks: item.remarks ?? "",
    });
  }

  function editUser(item: SafeUser) {
    startEdit("users", item.id, {
      name: item.name,
      username: item.username,
      role: item.role,
    });
  }

  async function saveForm() {
    if (!formSection) return;
    setFormError(null);
    if (formSection === "categories" && !values.category_name?.trim()) {
      setFormError("Category name is required.");
      return;
    }
    if (formSection === "suppliers" && !values.supplier_name?.trim()) {
      setFormError("Supplier name is required.");
      return;
    }
    if (formSection === "orders" && !values.order_number?.trim()) {
      setFormError("Order number is required.");
      return;
    }
    if (
      formSection === "users" &&
      (!values.name?.trim() || !values.username?.trim() || (!editingId && !values.password))
    ) {
      setFormError("Name and username are required. New accounts also need a password.");
      return;
    }

    setSaving(true);
    try {
      let result;
      if (formSection === "categories") {
        const payload = {
          category_name: values.category_name.trim(),
          description: values.description.trim() || null,
          status: values.status || "active",
        };
        result = editingId
          ? await routes.categories.update(editingId, payload)
          : await routes.categories.create(payload);
      } else if (formSection === "suppliers") {
        const payload = {
          supplier_name: values.supplier_name.trim(),
          contact_number: values.contact_number.trim() || null,
          email: values.email.trim() || null,
          address: values.address.trim() || null,
          status: values.status || "active",
        };
        result = editingId
          ? await routes.suppliers.update(editingId, payload)
          : await routes.suppliers.create(payload);
      } else if (formSection === "orders") {
        const supplierId = Number(values.supplier_id);
        const current = editingId ? orders.find((order) => order.id === editingId) : undefined;
        const payload = {
          order_number: values.order_number.trim(),
          supplier_id: Number.isInteger(supplierId) && supplierId > 0 ? supplierId : null,
          order_date: values.order_date || new Date().toISOString(),
          status: values.status || "pending",
          total_amount: current?.total_amount ?? 0,
          remarks: values.remarks.trim() || null,
        };
        result = editingId
          ? await routes.purchaseOrders.update(editingId, payload)
          : await routes.purchaseOrders.create(payload);
      } else if (editingId) {
        result = await routes.users.update(editingId, {
          name: values.name.trim(),
          username: values.username.trim(),
          role: values.role || "staff",
        });
      } else {
        result = await routes.users.create({
          name: values.name.trim(),
          username: values.username.trim(),
          password: values.password,
          role: values.role || "staff",
        });
      }

      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setFormSection(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(target: FormSection, id: number, label: string) {
    if (
      target === "users" &&
      users.filter((user) => user.role === "owner").length <= 1 &&
      users.find((user) => user.id === id)?.role === "owner"
    ) {
      showAlert("Cannot delete owner", "At least one owner account must remain.");
      return;
    }
    showAlert(`Delete ${label}?`, "This action cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const result =
            target === "categories"
              ? await routes.categories.remove(id)
              : target === "suppliers"
                ? await routes.suppliers.remove(id)
                : target === "orders"
                  ? await routes.purchaseOrders.remove(id)
                  : await routes.users.remove(id);
          if (!result.ok) showAlert("Could not delete", result.error);
          else load();
        },
      },
    ]);
  }

  function openOrderItemForm(orderId: number) {
    setItemOrderId(orderId);
    setSelectedProductId(products[0]?.id ?? null);
    setItemQuantity("1");
    const product = products[0];
    setItemCost(product ? String(product.cost_price) : "");
  }

  async function addOrderItem() {
    const quantity = Number(itemQuantity);
    const cost = Number(itemCost);
    if (itemOrderId == null || selectedProductId == null || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(cost) || cost < 0) {
      showAlert("Check item details", "Choose a product and enter a valid quantity and cost.");
      return;
    }
    const result = await routes.purchaseOrderItems.create({
      purchase_order_id: itemOrderId,
      product_id: selectedProductId,
      quantity,
      cost_price: cost,
    });
    if (!result.ok) {
      showAlert("Could not add item", result.error);
      return;
    }
    setItemOrderId(null);
    const totalResult = await recalculateOrderTotal(itemOrderId);
    if (!totalResult.ok) {
      showAlert("Item added, total not updated", totalResult.error);
    }
    load();
  }

  async function recalculateOrderTotal(orderId: number) {
    const order = orders.find((entry) => entry.id === orderId);
    if (!order) return { ok: false as const, error: "Purchase order not found." };
    const itemsResult = await routes.purchaseOrderItems.listByOrder(orderId);
    if (!itemsResult.ok) return itemsResult;
    const total = itemsResult.data.reduce((sum, item) => sum + item.subtotal, 0);
    return routes.purchaseOrders.update(orderId, {
      supplier_id: order.supplier_id,
      order_number: order.order_number,
      order_date: order.order_date,
      status: order.status,
      total_amount: total,
      remarks: order.remarks,
    });
  }

  async function removeOrderItem(item: PurchaseOrderItem) {
    showAlert("Remove order item?", "The purchase order item will be deleted.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          const result = await routes.purchaseOrderItems.remove(item.id);
          if (!result.ok) showAlert("Could not remove item", result.error);
          else {
            const totalResult = await recalculateOrderTotal(item.purchase_order_id);
            if (!totalResult.ok) {
              showAlert("Item removed, total not updated", totalResult.error);
            }
            load();
          }
        },
      },
    ]);
  }

  function openSaleForm() {
    setSaleNumber(`SALE-${Date.now()}`);
    setSaleType("CASH");
    setSalePaymentStatus("PAID");
    setSaleDiscount("0");
    setSaleRemarks("");
    setSaleProductId(products[0]?.id ?? null);
    setSaleQuantity("1");
    setSaleUnitPrice(products[0] ? String(products[0].selling_price) : "");
    setSaleDraftItems([]);
    setFormError(null);
    setSaleFormVisible(true);
  }

  function selectSaleProduct(productId: number) {
    const product = products.find((entry) => entry.id === productId);
    setSaleProductId(productId);
    setSaleUnitPrice(product ? String(product.selling_price) : "");
  }

  function addSaleDraftItem() {
    const product = products.find((entry) => entry.id === saleProductId);
    const quantity = Number(saleQuantity);
    const unitPrice = Number(saleUnitPrice);
    if (!product || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      setFormError("Choose a product and enter a valid quantity and unit price.");
      return;
    }
    setSaleDraftItems((items) => [
      ...items,
      {
        product_id: product.id,
        product_name: product.product_name,
        quantity,
        unit_price: unitPrice,
      },
    ]);
    setSaleQuantity("1");
    setFormError(null);
  }

  async function checkoutSale() {
    if (!saleNumber.trim() || saleDraftItems.length === 0) {
      setFormError("Enter a transaction number and add at least one product.");
      return;
    }
    const discount = Number(saleDiscount);
    if (!Number.isFinite(discount) || discount < 0) {
      setFormError("Discount must be zero or greater.");
      return;
    }
    const subtotal = saleDraftItems.reduce(
      (sum, item) => sum + item.quantity * item.unit_price,
      0,
    );
    if (discount > subtotal) {
      setFormError("Discount cannot exceed the sale subtotal.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const result = await routes.sales.checkout({
        sale: {
          transaction_number: saleNumber.trim(),
          sale_type: saleType,
          payment_status: salePaymentStatus,
          discount,
          remarks: saleRemarks.trim() || null,
        },
        items: saleDraftItems,
      });
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setSaleFormVisible(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const sectionCount = {
    categories: categories.length,
    suppliers: suppliers.length,
    orders: orders.length,
    sales: sales.length,
    users: users.length,
  }[section];

  return (
    <View style={styles.container}>
      <StoreHeader
        title="Manage your store"
        subtitle="Suppliers, orders, sales, and your team."
        count={sectionCount}
        eyebrow="MyTindahan · STORE TOOLS"
      />

      <View style={styles.body}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sectionTabs}
        >
          {SECTIONS.map((entry) => (
            <Pressable
              key={entry.id}
              onPress={() => setSection(entry.id)}
              style={[styles.sectionTab, section === entry.id && styles.sectionTabActive]}
            >
              <ThemedText
                type="smallBold"
                style={{ color: section === entry.id ? "#FFFFFF" : MUTED }}
              >
                {entry.label}
              </ThemedText>
            </Pressable>
          ))}
        </ScrollView>

        {loading ? (
          <StoreSkeleton variant="records" />
        ) : error ? (
          <View style={styles.center}>
            <ThemedText type="small" style={styles.errorText}>{error}</ThemedText>
            <Pressable onPress={load} style={styles.actionButton}>
              <ThemedText type="smallBold" style={styles.actionButtonText}>Retry</ThemedText>
            </Pressable>
          </View>
        ) : (
          <ScrollView
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  load();
                }}
                tintColor={BRAND_PURPLE}
              />
            }
            contentContainerStyle={styles.listContent}
          >
            {section === "categories" ? (
              <>
                <AddButton label="Add category" onPress={() => startCreate("categories")} />
                {categories.map((item) => (
                  <RecordRow
                    key={item.id}
                    title={item.category_name}
                    subtitle={item.description || "No description"}
                    badge={item.status}
                    onEdit={() => editCategory(item)}
                    onDelete={() => confirmDelete("categories", item.id, "category")}
                  />
                ))}
                {categories.length === 0 ? <EmptyState label="No categories yet." /> : null}
              </>
            ) : null}

            {section === "suppliers" ? (
              <>
                <AddButton label="Add supplier" onPress={() => startCreate("suppliers")} />
                {suppliers.map((item) => (
                  <RecordRow
                    key={item.id}
                    title={item.supplier_name}
                    subtitle={[item.contact_number, item.email].filter(Boolean).join(" · ") || item.address || "No contact details"}
                    badge={item.status}
                    onEdit={() => editSupplier(item)}
                    onDelete={() => confirmDelete("suppliers", item.id, "supplier")}
                  />
                ))}
                {suppliers.length === 0 ? <EmptyState label="No suppliers yet." /> : null}
              </>
            ) : null}

            {section === "orders" ? (
              <>
                <AddButton label="Create purchase order" onPress={() => startCreate("orders")} />
                {orders.map((order) => {
                  const supplier = suppliers.find((item) => item.id === order.supplier_id);
                  const items = orderItems.filter((item) => item.purchase_order_id === order.id);
                  const total = items.reduce((sum, item) => sum + item.subtotal, 0);
                  const expanded = expandedOrderId === order.id;
                  return (
                    <View key={order.id} style={styles.orderCard}>
                      <Pressable onPress={() => setExpandedOrderId(expanded ? null : order.id)}>
                        <View style={styles.rowTop}>
                          <View style={styles.rowMain}>
                            <ThemedText type="smallBold" style={styles.rowTitle} translate={false}>{order.order_number}</ThemedText>
                            <ThemedText type="small" style={styles.rowSubtitle}>
                              {supplier?.supplier_name ?? "No supplier"} · {order.order_date.slice(0, 10)}
                            </ThemedText>
                            <ThemedText type="small" style={styles.rowSubtitle}>
                              {items.length} items · ₱{total.toFixed(2)}
                            </ThemedText>
                          </View>
                          <ThemedText type="smallBold" style={styles.statusBadge}>{order.status}</ThemedText>
                        </View>
                      </Pressable>
                      <View style={styles.inlineActions}>
                        <SmallAction label="Edit" onPress={() => editOrder(order)} />
                        <SmallAction label={expanded ? "Hide items" : "Items"} onPress={() => setExpandedOrderId(expanded ? null : order.id)} />
                        <SmallAction label="Delete" destructive onPress={() => confirmDelete("orders", order.id, "purchase order")} />
                      </View>
                      {expanded ? (
                        <View style={styles.orderDetails}>
                          {items.map((item) => {
                            const product = products.find((entry) => entry.id === item.product_id);
                            return (
                              <View key={item.id} style={styles.itemRow}>
                                <ThemedText type="small" style={styles.itemName}>
                                  {product?.product_name ?? `Product #${item.product_id}`} · {item.quantity} × ₱{item.cost_price.toFixed(2)}
                                </ThemedText>
                                <Pressable onPress={() => removeOrderItem(item)}>
                                  <ThemedText type="smallBold" style={{ color: RED }}>Remove</ThemedText>
                                </Pressable>
                              </View>
                            );
                          })}
                          <Pressable style={styles.addItemButton} onPress={() => openOrderItemForm(order.id)}>
                            <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>+ Add product</ThemedText>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                {orders.length === 0 ? <EmptyState label="No purchase orders yet." /> : null}
              </>
            ) : null}

            {section === "sales" ? (
              <>
                <AddButton label="Record sale" onPress={openSaleForm} />
                {sales.map((sale) => {
                  const items = saleItems.filter((item) => item.sale_id === sale.id);
                  const customer = customers.find(
                    (entry) => entry.id === sale.customer_id,
                  );
                  return (
                    <View key={sale.id} style={styles.recordRow}>
                      <View style={styles.rowTop}>
                        <View style={styles.rowMain}>
                          <ThemedText type="smallBold" style={styles.rowTitle} translate={false}>{sale.transaction_number}</ThemedText>
                          {customer ? (
                            <ThemedText
                              type="smallBold"
                              style={styles.rowSubtitle}
                              translate={false}>
                              {customer.first_name} {customer.last_name}
                            </ThemedText>
                          ) : null}
                          <ThemedText type="small" style={styles.rowSubtitle}>
                            {sale.transaction_date.slice(0, 10)} · {sale.sale_type} · {items.length} items
                          </ThemedText>
                          <ThemedText type="small" style={styles.rowSubtitle}>
                            Total ₱{sale.total_amount.toFixed(2)} · {sale.payment_status}
                          </ThemedText>
                          {items.length > 0 ? (
                            <ThemedText type="small" style={styles.rowSubtitle} numberOfLines={2}>
                              {items.map((item) => `${item.product_name} × ${item.quantity}`).join(" · ")}
                            </ThemedText>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                })}
                {sales.length === 0 ? <EmptyState label="No sales recorded yet." /> : null}
                <ThemedText type="small" style={styles.notice}>
                  Completed sales are shown as a ledger. Deleting a sale does not restore stock.
                </ThemedText>
              </>
            ) : null}

            {section === "users" ? (
              <>
                <AddButton label="Add staff account" onPress={() => startCreate("users")} />
                {users.map((item) => (
                  <RecordRow
                    key={item.id}
                    title={item.name}
                    subtitle={`@${item.username}`}
                    badge={item.role}
                    onEdit={() => editUser(item)}
                    onDelete={() => confirmDelete("users", item.id, "account")}
                  />
                ))}
                {users.length === 0 ? <EmptyState label="No staff accounts yet." /> : null}
              </>
            ) : null}
            <View style={{ height: BottomTabInset + 24 }} />
          </ScrollView>
        )}
        {!loading && !error && refreshing ? (
          <StoreSkeletonOverlay variant="records" />
        ) : null}
      </View>

      <Modal visible={formSection !== null} animationType="slide" onRequestClose={() => setFormSection(null)}>
        <ThemedView style={styles.modalContainer}>
          <ModalHeader title={formTitle(formSection, editingId !== null)} />
          <SafeAreaView style={styles.modalBody} edges={["bottom"]}>
            <ScrollView contentContainerStyle={styles.formContent}>
              {formSection ? FIELD_CONFIG[formSection].map((field) => {
                if (field.key === "password" && editingId) return null;
                if (formSection === "orders" && field.key === "supplier_id") {
                  return (
                    <View key={field.key} style={styles.field}>
                      <ThemedText type="smallBold" style={styles.fieldLabel}>Supplier</ThemedText>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <View style={styles.choiceRow}>
                          <Choice label="None" selected={!values.supplier_id} onPress={() => setValues((v) => ({ ...v, supplier_id: "" }))} />
                          {suppliers.map((supplier) => (
                            <Choice
                              key={supplier.id}
                              label={supplier.supplier_name}
                              selected={values.supplier_id === String(supplier.id)}
                              onPress={() => setValues((v) => ({ ...v, supplier_id: String(supplier.id) }))}
                            />
                          ))}
                        </View>
                      </ScrollView>
                    </View>
                  );
                }
                if (field.options) {
                  return (
                    <View key={field.key} style={styles.field}>
                      <ThemedText type="smallBold" style={styles.fieldLabel}>{field.label}</ThemedText>
                      <View style={styles.choiceRow}>
                        {field.options.map((option) => (
                          <Choice
                            key={option}
                            label={option}
                            selected={values[field.key] === option}
                            onPress={() => setValues((v) => ({ ...v, [field.key]: option }))}
                          />
                        ))}
                      </View>
                    </View>
                  );
                }
                return (
                  <View key={field.key} style={styles.field}>
                    <ThemedText type="smallBold" style={styles.fieldLabel}>{field.label}</ThemedText>
                    <TextInput
                      style={[styles.input, { color: INK }]}
                      value={values[field.key] ?? ""}
                      onChangeText={(text) => setValues((v) => ({ ...v, [field.key]: text }))}
                      placeholder={field.placeholder}
                      placeholderTextColor={MUTED}
                      keyboardType={field.keyboardType ?? "default"}
                      secureTextEntry={field.key === "password"}
                      autoCapitalize={field.key === "username" ? "none" : "sentences"}
                    />
                  </View>
                );
              }) : null}
              {formError ? <ThemedText type="small" style={styles.errorText}>{formError}</ThemedText> : null}
              {formSection && editingId ? (
                <Pressable
                  onPress={() => {
                    const target = formSection;
                    const id = editingId;
                    setFormSection(null);
                    confirmDelete(target, id, target === "users" ? "account" : target.slice(0, -1));
                  }}
                  style={styles.deleteButton}
                >
                  <ThemedText type="smallBold" style={{ color: RED }}>Delete</ThemedText>
                </Pressable>
              ) : null}
            </ScrollView>
            <View style={styles.modalFooter}>
              <FooterButton label="Cancel" outline onPress={() => setFormSection(null)} />
              <FooterButton label={saving ? "Saving…" : "Save"} onPress={saveForm} disabled={saving} />
            </View>
          </SafeAreaView>
        </ThemedView>
      </Modal>

      <Modal visible={itemOrderId !== null} animationType="slide" onRequestClose={() => setItemOrderId(null)}>
        <ThemedView style={styles.modalContainer}>
          <ModalHeader title="Add order item" />
          <SafeAreaView style={styles.modalBody} edges={["bottom"]}>
            <ScrollView contentContainerStyle={styles.formContent}>
              <ThemedText type="smallBold" style={styles.fieldLabel}>Product</ThemedText>
              <View style={styles.choiceRow}>
                {products.map((product) => (
                  <Choice
                    key={product.id}
                    label={product.product_name}
                    selected={selectedProductId === product.id}
                    onPress={() => {
                      setSelectedProductId(product.id);
                      setItemCost(String(product.cost_price));
                    }}
                  />
                ))}
              </View>
              <FormInput label="Quantity" value={itemQuantity} onChangeText={setItemQuantity} keyboardType="decimal-pad" />
              <FormInput label="Unit cost" value={itemCost} onChangeText={setItemCost} keyboardType="decimal-pad" />
            </ScrollView>
            <View style={styles.modalFooter}>
              <FooterButton label="Cancel" outline onPress={() => setItemOrderId(null)} />
              <FooterButton label="Add item" onPress={addOrderItem} disabled={products.length === 0} />
            </View>
          </SafeAreaView>
        </ThemedView>
      </Modal>

      <Modal visible={saleFormVisible} animationType="slide" onRequestClose={() => setSaleFormVisible(false)}>
        <ThemedView style={styles.modalContainer}>
          <ModalHeader title="Record sale" />
          <SafeAreaView style={styles.modalBody} edges={["bottom"]}>
            <ScrollView contentContainerStyle={styles.formContent}>
              <FormInput label="Transaction number" value={saleNumber} onChangeText={setSaleNumber} />
              <ThemedText type="smallBold" style={styles.fieldLabel}>Sale type</ThemedText>
              <View style={styles.choiceRow}>
                {(["CASH", "CREDIT"] as const).map((value) => (
                  <Choice key={value} label={value} selected={saleType === value} onPress={() => setSaleType(value)} />
                ))}
              </View>
              <ThemedText type="smallBold" style={styles.fieldLabel}>Payment status</ThemedText>
              <View style={styles.choiceRow}>
                {(["UNPAID", "PARTIAL", "PAID"] as const).map((value) => (
                  <Choice key={value} label={value} selected={salePaymentStatus === value} onPress={() => setSalePaymentStatus(value)} />
                ))}
              </View>
              <ThemedText type="smallBold" style={styles.fieldLabel}>Product</ThemedText>
              <View style={styles.choiceRow}>
                {products.map((product) => (
                  <Choice
                    key={product.id}
                    label={product.product_name}
                    selected={saleProductId === product.id}
                    onPress={() => selectSaleProduct(product.id)}
                  />
                ))}
              </View>
              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <FormInput label="Quantity" value={saleQuantity} onChangeText={setSaleQuantity} keyboardType="decimal-pad" />
                </View>
                <View style={styles.flex}>
                  <FormInput label="Unit price" value={saleUnitPrice} onChangeText={setSaleUnitPrice} keyboardType="decimal-pad" />
                </View>
              </View>
              <Pressable style={styles.addItemButton} onPress={addSaleDraftItem}>
                <ThemedText type="smallBold" style={{ color: BRAND_PURPLE }}>Add selected product</ThemedText>
              </Pressable>
              {saleDraftItems.map((item, index) => (
                <View key={`${item.product_id}-${index}`} style={styles.itemRow}>
                  <ThemedText type="small" style={styles.itemName}>
                    {item.product_name} × {item.quantity} · ₱{(item.quantity * item.unit_price).toFixed(2)}
                  </ThemedText>
                  <Pressable onPress={() => setSaleDraftItems((items) => items.filter((_, itemIndex) => itemIndex !== index))}>
                    <ThemedText type="smallBold" style={{ color: RED }}>Remove</ThemedText>
                  </Pressable>
                </View>
              ))}
              <FormInput label="Discount" value={saleDiscount} onChangeText={setSaleDiscount} keyboardType="decimal-pad" />
              <FormInput label="Notes" value={saleRemarks} onChangeText={setSaleRemarks} />
              {formError ? <ThemedText type="small" style={styles.errorText}>{formError}</ThemedText> : null}
              <ThemedText type="small" style={styles.notice}>
                Checkout records all items and applies stock deductions in one transaction.
              </ThemedText>
            </ScrollView>
            <View style={styles.modalFooter}>
              <FooterButton label="Cancel" outline onPress={() => setSaleFormVisible(false)} />
              <FooterButton label={saving ? "Saving…" : "Checkout"} onPress={checkoutSale} disabled={saving || products.length === 0} />
            </View>
          </SafeAreaView>
        </ThemedView>
      </Modal>
    </View>
  );
}

function formTitle(section: FormSection | null, editing: boolean) {
  const names: Record<FormSection, string> = {
    categories: "Category",
    suppliers: "Supplier",
    orders: "Purchase order",
    users: "Staff account",
  };
  if (!section) return "Manage";
  return `${editing ? "Edit" : "Add"} ${names[section]}`;
}

function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.addButton}>
      <ThemedText type="smallBold" style={styles.addButtonText}>+ {label}</ThemedText>
    </Pressable>
  );
}

function EmptyState({ label }: { label: string }) {
  return <ThemedText type="small" style={styles.emptyState}>{label}</ThemedText>;
}

function RecordRow({
  title,
  subtitle,
  badge,
  onEdit,
  onDelete,
}: {
  title: string;
  subtitle: string;
  badge: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.recordRow}>
      <View style={styles.rowTop}>
        <View style={styles.rowMain}>
          <ThemedText type="smallBold" style={styles.rowTitle} translate={false}>{title}</ThemedText>
          <ThemedText
            type="small"
            style={styles.rowSubtitle}
            numberOfLines={2}
            translate={subtitle === "No description" || subtitle === "No contact details"}>
            {subtitle}
          </ThemedText>
        </View>
        <ThemedText type="smallBold" style={styles.statusBadge}>{badge}</ThemedText>
      </View>
      <View style={styles.inlineActions}>
        <SmallAction label="Edit" onPress={onEdit} />
        <SmallAction label="Delete" destructive onPress={onDelete} />
      </View>
    </View>
  );
}

function SmallAction({
  label,
  onPress,
  destructive,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={styles.smallAction}>
      <ThemedText type="smallBold" style={{ color: destructive ? RED : BRAND_PURPLE }}>{label}</ThemedText>
    </Pressable>
  );
}

function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceActive]}>
      <ThemedText type="smallBold" style={{ color: selected ? "#FFFFFF" : MUTED }}>{label}</ThemedText>
    </Pressable>
  );
}

function FormInput({
  label,
  value,
  onChangeText,
  keyboardType = "default",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "decimal-pad" | "phone-pad";
}) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" style={styles.fieldLabel}>{label}</ThemedText>
      <TextInput
        style={[styles.input, { color: INK }]}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholderTextColor={MUTED}
      />
    </View>
  );
}

function ModalHeader({ title }: { title: string }) {
  return (
    <SafeAreaView edges={["top"]} style={styles.headerSafe}>
      <View style={styles.header}>
        <ThemedText type="subtitle" style={[styles.headerTitle, { flex: 1 }]} numberOfLines={1}>
          {title}
        </ThemedText>
      </View>
    </SafeAreaView>
  );
}

function FooterButton({
  label,
  onPress,
  outline,
  disabled,
}: {
  label: string;
  onPress: () => void;
  outline?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.footerButton,
        outline ? styles.footerButtonOutline : styles.footerButtonFilled,
        disabled && styles.disabled,
      ]}
    >
      <ThemedText type="smallBold" style={{ color: outline ? BRAND_PURPLE : "#FFFFFF" }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = createAdaptiveStyles({
  container: { flex: 1, backgroundColor: SURFACE },
  headerSafe: { backgroundColor: BRAND_DARK },
  header: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: BRAND_DARK,
  },
  headerSide: { width: 44 },
  headerTitle: { color: INK, fontSize: 20, fontWeight: "700", textAlign: "center" },
  countBadge: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: { color: BRAND_PURPLE, fontSize: 12 },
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
  sectionTabs: { gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  sectionTab: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: 18, backgroundColor: "#F0EEE6" },
  sectionTabActive: { backgroundColor: BRAND_PURPLE },
  listContent: { padding: 16, paddingTop: 8, gap: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 10 },
  errorText: { color: RED, textAlign: "center" },
  emptyState: { color: MUTED, textAlign: "center", padding: 24 },
  addButton: {
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    backgroundColor: BRAND_LAVENDER,
  },
  addButtonText: { color: BRAND_PURPLE },
  recordRow: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: LINE, backgroundColor: "#FFFFFF" },
  orderCard: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: LINE, backgroundColor: "#FFFFFF" },
  rowTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  rowMain: { flex: 1, gap: 3 },
  rowTitle: { color: INK, fontSize: 15 },
  rowSubtitle: { color: MUTED },
  statusBadge: { color: BRAND_PURPLE, backgroundColor: BRAND_LAVENDER, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, overflow: "hidden" },
  inlineActions: { flexDirection: "row", gap: 18, marginTop: 12 },
  smallAction: { paddingVertical: 2 },
  orderDetails: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE, marginTop: 12, paddingTop: 10, gap: 9 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  itemName: { flex: 1, color: INK },
  addItemButton: { alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 2 },
  notice: { color: MUTED, marginTop: 8 },
  actionButton: { backgroundColor: BRAND_LAVENDER, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  actionButtonText: { color: BRAND_PURPLE },
  modalContainer: { flex: 1, backgroundColor: SURFACE },
  modalBody: { flex: 1, backgroundColor: SURFACE },
  formContent: { padding: 20, gap: 14 },
  field: { gap: 7 },
  fieldLabel: { color: INK },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: "#FFFFFF",
  },
  choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, backgroundColor: "#F0EEE6" },
  choiceActive: { backgroundColor: BRAND_PURPLE },
  modalFooter: { flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: LINE },
  footerButton: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  footerButtonOutline: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: BRAND_PURPLE },
  footerButtonFilled: { backgroundColor: BRAND_PURPLE },
  disabled: { opacity: 0.55 },
  deleteButton: { alignItems: "center", padding: 14, borderRadius: 14, backgroundColor: StoreColors.redSoft },
  twoCol: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
});
