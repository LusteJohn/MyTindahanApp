/**
 * Model for the `utang_participants` table.
 * Legacy participant record for an utang.
 *
 * A group participant is not automatically liable for the debt. The
 * designated payer is responsible for the complete common balance.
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