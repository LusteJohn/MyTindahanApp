/**
 * Model for the `sales` table.
 * Buy & sell transactions (cash or credit).
 */

export type SaleType = 'CASH' | 'CREDIT';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

export interface Sale {
  id: number;
  transaction_number: string;
  transaction_date: string;
  customer_id: number | null;
  sale_type: string;
  payment_status: string;
  subtotal: number;
  discount: number;
  total_amount: number;
  created_by: number | null;
  remarks: string | null;
  created_at: string;
}

export interface NewSale {
  transaction_number: string;
  transaction_date?: string;
  customer_id?: number | null;
  sale_type?: SaleType;
  payment_status?: PaymentStatus;
  subtotal?: number;
  discount?: number;
  total_amount?: number;
  created_by?: number | null;
  remarks?: string | null;
}

export interface UpdateSale {
  transaction_number?: string;
  transaction_date?: string;
  customer_id?: number | null;
  sale_type?: SaleType;
  payment_status?: PaymentStatus;
  subtotal?: number;
  discount?: number;
  total_amount?: number;
  remarks?: string | null;
}

/**
 * A sale together with its line items. Returned by relationship-aware
 * service queries.
 */
export interface SaleWithItems extends Sale {
  items: import('./SaleItem').SaleItem[];
}