/**
 * Model for the `utangs` table.
 * Debts / credit extended to customers.
 *
 * utang_mode:
 *   INDIVIDUAL - one customer is responsible for the entire amount
 *   SHARED     - two customers split the total (e.g. 50/50)
 *   COMMON     - a group purchase with one responsible payer; participation
 *                alone does not make a customer liable
 */

export type UtangMode = 'INDIVIDUAL' | 'SHARED' | 'COMMON';
export type UtangStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

export interface Utang {
  id: number;
  reference_number: string;
  utang_mode: string;
  customer_id: number | null;
  group_id: number | null;
  payer_id: number | null;
  description: string | null;
  total_amount: number;
  amount_paid: number;
  remaining_balance: number;
  status: string;
  due_date: string | null;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export interface NewUtang {
  reference_number: string;
  utang_mode: UtangMode;
  customer_id?: number | null;
  group_id?: number | null;
  payer_id?: number | null;
  description?: string | null;
  total_amount: number;
  due_date?: string | null;
  created_by?: number | null;
}

export interface UpdateUtang {
  reference_number?: string;
  description?: string | null;
  total_amount?: number;
  due_date?: string | null;
  status?: UtangStatus;
}

/** An utang joined with its participants and payment history. */
export interface UtangWithDetails extends Utang {
  participants: import('./UtangParticipant').UtangParticipant[];
  payments: import('./UtangPayment').UtangPayment[];
}