/**
 * Model for the `utang_participants` table.
 * Who owes what share of an utang.
 *
 * For INDIVIDUAL there is a single participant (the customer).
 * For SHARED there are two participants with split shares.
 * For COMMON there is one participant per group member, and exactly
 * one of them has `is_payer = 1` (the designated payer).
 */

export interface UtangParticipant {
  id: number;
  utang_id: number;
  customer_id: number;
  share_amount: number;
  is_payer: number;
  created_at: string;
}

export interface NewUtangParticipant {
  utang_id: number;
  customer_id: number;
  share_amount: number;
  is_payer?: number;
}