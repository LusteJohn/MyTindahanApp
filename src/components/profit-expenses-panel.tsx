import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { LocalizedPressable as Pressable } from "@/components/localized-controls";
import { LocalizedTextInput as TextInput } from "@/components/localized-text-input";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { translateText, useAppLanguage } from "@/components/app-language-provider";
import {
  createAdaptiveStyles,
  MaxContentWidth,
  StoreColors,
} from "@/constants/theme";
import type { Product } from "@backend/models/Product";
import type { Sale } from "@backend/models/Sale";
import type { SaleItem } from "@backend/models/SaleItem";
import type { Expense } from "@backend/models/Expense";
import { routes } from "@backend/routes";

const EXPENSE_CATEGORIES = ["Rent", "Utilities", "Staff", "Transport", "Other"];

export function ProfitExpensesPanel({
  sales,
  saleItems,
  products,
}: {
  sales: Sale[];
  saleItems: SaleItem[];
  products: Product[];
}) {
  const { language } = useAppLanguage();
  const range = getLast30Days();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [expenseDate, setExpenseDate] = useState(range.endDate);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const loadExpenses = useCallback(async () => {
    setError(null);
    try {
      const result = await routes.expenses.listByDateRange(
        range.startDate,
        range.endDate,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setExpenses(result.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [range.endDate, range.startDate]);

  useFocusEffect(
    useCallback(() => {
      void loadExpenses();
    }, [loadExpenses]),
  );

  const summary = buildProfitSummary(sales, saleItems, products, expenses, range);

  async function saveExpense() {
    const parsedAmount = amount.trim();
    const amountIsValid = /^\d+(?:\.\d{1,2})?$/.test(parsedAmount);
    const amountCentavos = amountIsValid
      ? Math.round(Number(parsedAmount) * 100)
      : 0;
    if (!isDateKey(expenseDate)) {
      setFormError("Enter a valid date in YYYY-MM-DD format.");
      return;
    }
    if (expenseDate < range.startDate || expenseDate > range.endDate) {
      setFormError("Expense date must be within the last 30 days.");
      return;
    }
    if (
      !amountIsValid ||
      !Number.isSafeInteger(amountCentavos) ||
      amountCentavos <= 0
    ) {
      setFormError("Enter an expense amount greater than zero.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const result = await routes.expenses.create({
        expense_date: expenseDate,
        category,
        amount_centavos: amountCentavos,
        note,
      });
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setAmount("");
      setNote("");
      setExpenseDate(range.endDate);
      setFormVisible(false);
      await loadExpenses();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View>
      <ThemedText type="smallBold" style={styles.sectionTitle}>
        Profit &amp; expenses
      </ThemedText>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.flex}>
            <ThemedText type="smallBold" style={styles.title}>
              Last 30 days
            </ThemedText>
            <ThemedText type="small" style={styles.subtitle}>
              Sales, product costs, and recorded expenses
            </ThemedText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Record an expense"
            onPress={() => {
              setFormError(null);
              setFormVisible(true);
            }}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={styles.addButtonText}>
              + Expense
            </ThemedText>
          </Pressable>
        </View>

        <MetricRow label="Sales" value={formatMoney(summary.salesCentavos)} />
        <MetricRow
          label="Product costs (COGS)"
          value={formatMoney(summary.costCentavos)}
        />
        <MetricRow
          label={
            summary.hasUnavailableCosts
              ? "Gross profit (incomplete)"
              : summary.hasEstimatedCosts
                ? "Gross profit (estimated)"
                : "Gross profit"
          }
          value={formatMoney(summary.grossProfitCentavos)}
          emphasized
        />
        <MetricRow label="Expenses" value={formatMoney(summary.expensesCentavos)} />
        <MetricRow
          label={
            summary.hasUnavailableCosts
              ? "Net profit (incomplete)"
              : summary.hasEstimatedCosts
                ? "Net profit (estimated)"
                : "Net profit"
          }
          value={formatMoney(summary.netProfitCentavos)}
          emphasized
        />

        {summary.hasUnavailableCosts ? (
          <ThemedText type="small" style={styles.notice}>
            {summary.unavailableCostItems}{" "}
            {translateText(
              "older sale item(s) have no saved or current product cost. Profit is overstated by those unknown costs.",
              language,
            )}
          </ThemedText>
        ) : summary.hasEstimatedCosts ? (
          <ThemedText type="small" style={styles.notice}>
            Older sales use current product costs where a saved cost is unavailable.
          </ThemedText>
        ) : null}
        {error ? (
          <View style={styles.errorWrap}>
            <ThemedText type="small" style={styles.errorText}>
              {translateText("Could not load expenses:", language)} {error}
            </ThemedText>
            <Pressable
              onPress={() => void loadExpenses()}
              style={styles.retryButton}>
              <ThemedText type="smallBold" style={styles.addButtonText}>
                Retry
              </ThemedText>
            </Pressable>
          </View>
        ) : null}
        {expenses.length > 0 ? (
          <View style={styles.expenseList}>
            <ThemedText type="smallBold" style={styles.expenseListTitle}>
              Recent expenses
            </ThemedText>
            {expenses.slice(0, 4).map((expense) => (
              <View key={expense.id} style={styles.expenseRow}>
                <View style={styles.flex}>
                  <ThemedText type="smallBold" style={styles.expenseCategory}>
                    {translateText(expense.category, language)}
                  </ThemedText>
                  <ThemedText type="small" style={styles.subtitle}>
                    {expense.expense_date}
                    {expense.note ? ` · ${expense.note}` : ""}
                  </ThemedText>
                </View>
                <ThemedText type="smallBold" style={styles.expenseAmount}>
                  {formatMoney(expense.amount_centavos)}
                </ThemedText>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <Modal
        visible={formVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!saving) setFormVisible(false);
        }}>
        <View style={styles.modalBackdrop}>
          <ThemedView style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <ThemedText type="subtitle" style={styles.title}>
                  Record an expense
                </ThemedText>
                <ThemedText type="small" style={styles.subtitle}>
                  Inventory purchases are counted as product costs when sold, so don&apos;t record them here.
                </ThemedText>
                <ThemedText type="small" style={styles.subtitle}>
                  Expense date must be within the last 30 days.
                </ThemedText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close expense form"
                disabled={saving}
                onPress={() => setFormVisible(false)}
                style={styles.closeButton}>
                <ThemedText style={styles.closeText}>×</ThemedText>
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.formContent}>
              <ThemedText type="smallBold" style={styles.fieldLabel}>
                Date (YYYY-MM-DD)
              </ThemedText>
              <TextInput
                value={expenseDate}
                onChangeText={setExpenseDate}
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={StoreColors.muted}
                autoCapitalize="none"
              />
              <ThemedText type="smallBold" style={styles.fieldLabel}>
                Category
              </ThemedText>
              <View style={styles.categoryRow}>
                {EXPENSE_CATEGORIES.map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: item === category }}
                    onPress={() => setCategory(item)}
                    style={[
                      styles.categoryChip,
                      item === category && styles.categoryChipActive,
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={[
                        styles.categoryText,
                        item === category && styles.categoryTextActive,
                      ]}>
                      {translateText(item, language)}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
              <ThemedText type="smallBold" style={styles.fieldLabel}>
                Amount (PHP)
              </ThemedText>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                style={styles.input}
                placeholder="0.00"
                placeholderTextColor={StoreColors.muted}
                keyboardType="decimal-pad"
              />
              <ThemedText type="smallBold" style={styles.fieldLabel}>
                Note (optional)
              </ThemedText>
              <TextInput
                value={note}
                onChangeText={setNote}
                style={styles.input}
                placeholder="What was this expense for?"
                placeholderTextColor={StoreColors.muted}
                maxLength={200}
              />
              {formError ? (
                <ThemedText type="small" style={styles.errorText}>
                  {formError}
                </ThemedText>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void saveExpense()}
                style={({ pressed }) => [
                  styles.saveButton,
                  (pressed || saving) && styles.pressed,
                ]}>
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <ThemedText type="smallBold" style={styles.saveButtonText}>
                    Save expense
                  </ThemedText>
                )}
              </Pressable>
            </ScrollView>
          </ThemedView>
        </View>
      </Modal>
    </View>
  );
}

function MetricRow({
  label,
  value,
  emphasized,
}: {
  label: string;
  value: string;
  emphasized?: boolean;
}) {
  return (
    <View style={[styles.metricRow, emphasized && styles.metricEmphasized]}>
      <ThemedText
        type={emphasized ? "smallBold" : "small"}
        style={styles.metricLabel}>
        {label}
      </ThemedText>
      <ThemedText
        type="smallBold"
        style={emphasized ? styles.metricValueEmphasized : styles.metricValue}>
        {value}
      </ThemedText>
    </View>
  );
}

function buildProfitSummary(
  sales: Sale[],
  saleItems: SaleItem[],
  products: Product[],
  expenses: Expense[],
  range: { startDate: string; endDate: string },
) {
  let salesCentavos = 0;
  const saleIds = new Set<number>();
  for (const sale of sales) {
    const date = getLocalDateKey(sale.transaction_date);
    if (!date || date < range.startDate || date > range.endDate) continue;
    const total = Number(sale.total_amount);
    if (!Number.isFinite(total)) continue;
    salesCentavos += Math.round(total * 100);
    saleIds.add(sale.id);
  }

  const productCosts = new Map<number, number>();
  for (const product of products) {
    const costCentavos = Math.round(Number(product.cost_price) * 100);
    if (Number.isSafeInteger(costCentavos) && costCentavos >= 0) {
      productCosts.set(product.id, costCentavos);
    }
  }
  let costCentavos = 0;
  let estimatedItems = 0;
  let unavailableCostItems = 0;
  const saleIdsWithItems = new Set<number>();
  for (const item of saleItems) {
    if (!saleIds.has(item.sale_id)) continue;
    saleIdsWithItems.add(item.sale_id);
    const quantity = Number(item.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      unavailableCostItems += 1;
      continue;
    }
    let unitCost = item.unit_cost_centavos;
    if (
      unitCost != null &&
      (!Number.isSafeInteger(unitCost) || unitCost < 0)
    ) {
      unitCost = null;
    }
    if (unitCost == null && item.product_id != null) {
      unitCost = productCosts.get(item.product_id) ?? null;
      if (unitCost != null) estimatedItems += 1;
    }
    if (unitCost == null) {
      unavailableCostItems += 1;
      continue;
    }
    const lineCostCentavos = Math.round(quantity * unitCost);
    if (!Number.isSafeInteger(lineCostCentavos)) {
      unavailableCostItems += 1;
      continue;
    }
    costCentavos += lineCostCentavos;
  }
  for (const saleId of saleIds) {
    if (!saleIdsWithItems.has(saleId)) unavailableCostItems += 1;
  }
  const expensesCentavos = expenses.reduce(
    (total, expense) => total + expense.amount_centavos,
    0,
  );
  const grossProfitCentavos = salesCentavos - costCentavos;
  return {
    salesCentavos,
    costCentavos,
    expensesCentavos,
    grossProfitCentavos,
    netProfitCentavos: grossProfitCentavos - expensesCentavos,
    hasEstimatedCosts: estimatedItems > 0,
    hasUnavailableCosts: unavailableCostItems > 0,
    unavailableCostItems,
  };
}

function getLast30Days(): { startDate: string; endDate: string } {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - 29);
  const endDate = formatDateKey(today);
  return {
    startDate: formatDateKey(start),
    endDate,
  };
}

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function getLocalDateKey(value: string): string | null {
  const dateOnly = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  if (dateOnly && !hasTimezone) return dateOnly[1];
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : formatDateKey(date);
}

function formatDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatMoney(centavos: number): string {
  return `₱${(centavos / 100).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const styles = createAdaptiveStyles({
  flex: { flex: 1 },
  sectionTitle: {
    color: StoreColors.ink,
    fontSize: 16,
    marginTop: 22,
    marginBottom: 12,
  },
  card: {
    gap: 8,
    marginBottom: 14,
    padding: 16,
    borderRadius: 18,
    backgroundColor: StoreColors.surface,
    borderWidth: 1,
    borderColor: StoreColors.line,
    maxWidth: MaxContentWidth,
    width: "100%",
    alignSelf: "center",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  title: { color: StoreColors.ink },
  subtitle: { color: StoreColors.muted, fontSize: 11 },
  addButton: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    justifyContent: "center",
    backgroundColor: StoreColors.pale,
  },
  addButtonText: { color: StoreColors.primary },
  metricRow: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: StoreColors.line,
  },
  metricEmphasized: { minHeight: 38 },
  metricLabel: { flex: 1, color: StoreColors.muted },
  metricValue: { color: StoreColors.ink },
  metricValueEmphasized: { color: StoreColors.primary },
  notice: { color: StoreColors.amber, lineHeight: 17, marginTop: 4 },
  errorWrap: { gap: 5, marginTop: 4 },
  errorText: { color: StoreColors.red },
  retryButton: { alignSelf: "flex-start", paddingVertical: 5 },
  expenseList: { gap: 8, marginTop: 8 },
  expenseListTitle: { color: StoreColors.ink },
  expenseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
  },
  expenseCategory: { color: StoreColors.ink },
  expenseAmount: { color: StoreColors.ink },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  modalCard: {
    maxHeight: "90%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingBottom: 12,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { color: StoreColors.ink, fontSize: 26 },
  formContent: { gap: 9, paddingBottom: 20 },
  fieldLabel: { color: StoreColors.ink, marginTop: 5 },
  input: {
    minHeight: 46,
    color: StoreColors.ink,
    backgroundColor: StoreColors.background,
    borderWidth: 1,
    borderColor: StoreColors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  categoryRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: StoreColors.line,
  },
  categoryChipActive: {
    backgroundColor: StoreColors.pale,
    borderColor: StoreColors.primary,
  },
  categoryText: { color: StoreColors.muted },
  categoryTextActive: { color: StoreColors.primary },
  saveButton: {
    minHeight: 48,
    marginTop: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: StoreColors.primary,
  },
  saveButtonText: { color: "#FFFFFF" },
  pressed: { opacity: 0.75 },
});
