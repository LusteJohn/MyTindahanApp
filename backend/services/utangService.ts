import { getDatabase } from '../database';
import { TABLES } from '../config/db';
import type {
  Utang,
  NewUtang,
  UpdateUtang,
  UtangMode,
  UtangWithDetails,
} from '../models/Utang';
import type { UtangParticipant } from '../models/UtangParticipant';
import type { UtangPayment, NewUtangPayment } from '../models/UtangPayment';

/**
 * Service layer for the `utangs` table (debts / credit).
 *
 * The three utang modes:
 *   INDIVIDUAL - one customer owes the whole amount
 *   SHARED     - two customers split the total (share_amount each)
 *   COMMON     - group members are participants; one designated payer is
 *                responsible for the complete amount
 *
 * `createUtang` writes the utang + its participants atomically.
 * `addPayment` records a partial payment and recalculates
 * amount_paid / remaining_balance / status (UNPAID -> PARTIAL -> PAID).
 */

export interface ParticipantInput {
  customer_id: number;
  share_amount: number;
  is_payer?: boolean;
}

export interface CreateUtangInput {
  utang: NewUtang;
  participants: ParticipantInput[];
}

export async function findAll(): Promise<Utang[]> {
  const db = await getDatabase();
  return db.getAllAsync<Utang>(`SELECT * FROM ${TABLES.utangs} ORDER BY id DESC`);
}

export async function findById(id: number): Promise<Utang | null> {
  const db = await getDatabase();
  return db.getFirstAsync<Utang>(`SELECT * FROM ${TABLES.utangs} WHERE id = ?`, [id]);
}

export async function findByReference(
  referenceNumber: string
): Promise<Utang | null> {
  const db = await getDatabase();
  return db.getFirstAsync<Utang>(
    `SELECT * FROM ${TABLES.utangs} WHERE reference_number = ?`,
    [referenceNumber]
  );
}

export async function remove(id: number): Promise<void> {
  const db = await getDatabase();
  // participants + payments cascade on delete.
  await db.runAsync(`DELETE FROM ${TABLES.utangs} WHERE id = ?`, [id]);
}

/** Relationship-aware: utang + participants + payments. */
export async function findByIdWithDetails(
  id: number
): Promise<UtangWithDetails | null> {
  const db = await getDatabase();
  const utang = await findById(id);
  if (!utang) return null;

  const participants = await db.getAllAsync<UtangParticipant>(
    `SELECT * FROM ${TABLES.utangParticipants} WHERE utang_id = ? ORDER BY id ASC`,
    [id]
  );
  const payments = await db.getAllAsync<UtangPayment>(
    `SELECT * FROM ${TABLES.utangPayments} WHERE utang_id = ? ORDER BY id ASC`,
    [id]
  );

  return { ...utang, participants, payments };
}

function statusFor(remaining: number, total: number): 'UNPAID' | 'PARTIAL' | 'PAID' {
  if (remaining <= 0) return 'PAID';
  if (remaining < total) return 'PARTIAL';
  return 'UNPAID';
}

/**
 * Creates an utang with its participants atomically.
 * Validates the mode/participant shape:
 *   INDIVIDUAL -> exactly 1 participant, is_payer true
 *   SHARED     -> exactly 2 participants
 *   COMMON     -> 2+ participants, exactly 1 payer
 */
export async function createUtang(input: CreateUtangInput): Promise<number> {
  const db = await getDatabase();

  const mode: UtangMode = input.utang.utang_mode;
  const participants = input.participants ?? [];

  if (participants.length === 0) {
    throw new Error('At least one participant is required');
  }

  if (mode === 'INDIVIDUAL' && participants.length !== 1) {
    throw new Error('INDIVIDUAL utang must have exactly one participant');
  }
  if (mode === 'SHARED' && participants.length !== 2) {
    throw new Error('SHARED utang must have exactly two participants');
  }
  if (mode === 'COMMON') {
    const payerCount = participants.filter((p) => p.is_payer).length;
    if (payerCount !== 1) {
      throw new Error('COMMON utang must have exactly one designated payer');
    }
  }

  const total = input.utang.total_amount;
  if (total < 0) throw new Error('Total amount cannot be negative');

  // For INDIVIDUAL/SHARED, if shares are not provided, split evenly.
  const normalized = participants.map((p, idx) => {
    let share = p.share_amount;
    if (share == null || share <= 0) {
      share = total / participants.length;
    }
    const isPayer =
      mode === 'INDIVIDUAL'
        ? idx === 0
        : mode === 'COMMON'
          ? !!p.is_payer
          : idx === 0; // SHARED: first is payer by default
    return { ...p, share_amount: share, is_payer: isPayer };
  });

  let newId: number | null = null;

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `INSERT INTO ${TABLES.utangs}
         (reference_number, utang_mode, customer_id, group_id, payer_id,
          description, total_amount, amount_paid, remaining_balance, status,
          due_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'UNPAID', ?, ?)`,
      [
        input.utang.reference_number,
        mode,
        input.utang.customer_id ?? null,
        input.utang.group_id ?? null,
        input.utang.payer_id ?? normalized.find((p) => p.is_payer)?.customer_id ?? null,
        input.utang.description ?? null,
        total,
        total,
        input.utang.due_date ?? null,
        input.utang.created_by ?? null,
      ]
    );
    newId = result.lastInsertRowId;

    for (const p of normalized) {
      await db.runAsync(
        `INSERT INTO ${TABLES.utangParticipants}
           (utang_id, customer_id, share_amount, is_payer)
         VALUES (?, ?, ?, ?)`,
        [newId, p.customer_id, p.share_amount, p.is_payer ? 1 : 0]
      );
    }
  });

  if (newId == null) throw new Error('Failed to create utang');
  return newId;
}

/**
 * Records a partial payment and recalculates the utang totals/status.
 * Returns the updated utang row.
 */
export async function addPayment(
  input: NewUtangPayment
): Promise<Utang> {
  const db = await getDatabase();

  if (input.amount == null || input.amount <= 0) {
    throw new Error('Payment amount must be greater than zero');
  }

  let updated: Utang | null = null;

  await db.withTransactionAsync(async () => {
    const utang = await db.getFirstAsync<Utang>(
      `SELECT * FROM ${TABLES.utangs} WHERE id = ?`,
      [input.utang_id]
    );
    if (!utang) throw new Error('Utang not found');

    if (input.amount > utang.remaining_balance) {
      throw new Error('Payment exceeds the remaining balance');
    }

    await db.runAsync(
      `INSERT INTO ${TABLES.utangPayments}
         (utang_id, amount, payment_date, remarks, recorded_by)
       VALUES (?, ?, ?, ?, ?)`,
      [
        input.utang_id,
        input.amount,
        input.payment_date ?? new Date().toISOString(),
        input.remarks ?? null,
        input.recorded_by ?? null,
      ]
    );

    const amountPaid = utang.amount_paid + input.amount;
    const remaining = utang.total_amount - amountPaid;
    const status = statusFor(remaining, utang.total_amount);

    await db.runAsync(
      `UPDATE ${TABLES.utangs}
         SET amount_paid = ?, remaining_balance = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [amountPaid, remaining, status, input.utang_id]
    );

    const row = await db.getFirstAsync<Utang>(
      `SELECT * FROM ${TABLES.utangs} WHERE id = ?`,
      [input.utang_id]
    );
    if (!row) throw new Error('Failed to reload utang');
    updated = row;
  });

  if (!updated) throw new Error('Failed to record payment');
  return updated;
}

export async function update(id: number, utang: UpdateUtang): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE ${TABLES.utangs}
       SET reference_number = ?,
           description = ?,
           total_amount = ?,
           due_date = ?,
           status = ?,
           updated_at = datetime('now')
     WHERE id = ?`,
    [
      utang.reference_number ?? '',
      utang.description ?? null,
      utang.total_amount ?? 0,
      utang.due_date ?? null,
      utang.status ?? 'UNPAID',
      id,
    ]
  );
}