/**
 * Model for the `utang_payments` table.
 * Partial payment log for an utang. Each row records an arbitrary
 * amount paid; the parent utang's amount_paid / remaining_balance /
 * status are recalculated after every payment.
 */

export interface UtangPayment {
  id: number;
  utang_id: number;
  amount: number;
  payment_date: string;
  remarks: string | null;
  recorded_by: number | null;
  created_at: string;
}

export interface NewUtangPayment {
  utang_id: number;
  amount: number;
  payment_date?: string;
  remarks?: string | null;
  recorded_by?: number | null;
}