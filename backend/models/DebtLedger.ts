export type DebtType = 'INDIVIDUAL' | 'SHARED' | 'COMMON';
export type DebtPaymentStrategy = 'OLDEST_FIRST' | 'BY_DATE' | 'BY_PRODUCT';

export interface DebtAccountSummary {
  id: number;
  customer_id: number;
  customer_code: string;
  first_name: string;
  last_name: string;
  contact_number: string | null;
  outstanding_centavos: number;
  obligation_count: number;
  last_obligation_date: string | null;
  overdue_centavos: number;
  upcoming_due_centavos: number;
  upcoming_due_date: string | null;
  next_due_date: string | null;
  oldest_unpaid_date: string | null;
  last_activity_date: string | null;
}

export interface DebtObligation {
  id: number;
  debt_account_id: number;
  legacy_utang_id: number | null;
  reference_number: string;
  debt_type: DebtType;
  group_id: number | null;
  description: string | null;
  source_reference: string | null;
  obligation_kind: 'PURCHASE' | 'OPENING_BALANCE';
  obligation_date: string;
  due_date: string | null;
  total_centavos: number;
  created_by: number | null;
  created_at: string;
  paid_centavos: number;
  remaining_centavos: number;
  participants: string[];
}

export interface DebtObligationItemBalance {
  id: number;
  obligation_id: number;
  reference_number: string;
  debt_type: DebtType;
  obligation_date: string;
  product_id: number | null;
  product_name: string;
  image_uri: string | null;
  quantity: number;
  unit_price_centavos: number;
  line_total_centavos: number;
  paid_centavos: number;
  remaining_centavos: number;
}

export interface DebtPaymentHistory {
  id: number;
  amount_centavos: number;
  payment_date: string;
  external_reference: string | null;
  remarks: string | null;
  allocation_summary: string | null;
}

export interface DebtCustomerLedger {
  customer_id: number;
  debt_account_id: number | null;
  outstanding_centavos: number;
  obligations: DebtObligation[];
  items: DebtObligationItemBalance[];
  payments: DebtPaymentHistory[];
}
