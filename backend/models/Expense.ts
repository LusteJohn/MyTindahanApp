export interface Expense {
  id: number;
  expense_date: string;
  category: string;
  amount_centavos: number;
  note: string | null;
  created_at: string;
}

export interface NewExpense {
  expense_date: string;
  category: string;
  amount_centavos: number;
  note?: string | null;
}
