import * as utangService from '../services/utangService';
import * as customerService from '../services/customerService';
import * as customerGroupService from '../services/customerGroupService';
import type {
  Utang,
  NewUtang,
  UpdateUtang,
  UtangWithDetails,
} from '../models/Utang';
import type { CreateUtangInput } from '../services/utangService';
import type { NewUtangPayment } from '../models/UtangPayment';
import { fail, run, type ControllerResult } from './result';

/**
 * Controller for the `utangs` table (debts / credit).
 *
 * Distinguishes the three utang modes and supports partial payments:
 *   INDIVIDUAL - one customer owes the whole amount
 *   SHARED     - two customers split the total
 *   COMMON     - a group purchase with one responsible payer; participation
 *                alone does not create liability
 */

const UTANG_MODES = ['INDIVIDUAL', 'SHARED', 'COMMON'];

export async function listUtangs(): Promise<ControllerResult<Utang[]>> {
  return run(() => utangService.findAll());
}

export async function getUtang(id: number): Promise<ControllerResult<Utang>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid utang id');
  }
  return run(async () => {
    const utang = await utangService.findById(id);
    if (!utang) throw new Error('Utang not found');
    return utang;
  });
}

/** Returns an utang with its participants and payment history. */
export async function getUtangWithDetails(
  id: number
): Promise<ControllerResult<UtangWithDetails>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid utang id');
  }
  return run(async () => {
    const utang = await utangService.findByIdWithDetails(id);
    if (!utang) throw new Error('Utang not found');
    return utang;
  });
}

/**
 * Creates an utang. Validates the mode and participants, then delegates
 * to the service which writes the utang + participants atomically.
 */
export async function createUtang(
  input: CreateUtangInput
): Promise<ControllerResult<number>> {
  if (!input.utang.reference_number?.trim()) {
    return fail('Reference number is required');
  }
  if (!UTANG_MODES.includes(input.utang.utang_mode)) {
    return fail('utang_mode must be INDIVIDUAL, SHARED, or COMMON');
  }
  if (input.utang.total_amount == null || input.utang.total_amount < 0) {
    return fail('Total amount must be zero or greater');
  }

  return run(async () => {
    const existing = await utangService.findByReference(
      input.utang.reference_number
    );
    if (existing) throw new Error('Reference number already exists');

    // Validate referenced customers / group exist.
    const ids = (input.participants ?? []).map((p) => p.customer_id);
    for (const cid of ids) {
      if (!Number.isInteger(cid) || cid <= 0) {
        throw new Error('Invalid customer in participants');
      }
      const customer = await customerService.findById(cid);
      if (!customer) throw new Error('Referenced customer not found');
    }

    if (input.utang.group_id != null) {
      const group = await customerGroupService.findById(input.utang.group_id);
      if (!group) throw new Error('Referenced group not found');
    }

    return utangService.createUtang(input);
  });
}

/**
 * Records a partial payment. The remaining balance is recalculated
 * automatically (UNPAID -> PARTIAL -> PAID).
 */
export async function payUtang(
  input: NewUtangPayment
): Promise<ControllerResult<Utang>> {
  if (!Number.isInteger(input.utang_id) || input.utang_id <= 0) {
    return fail('Invalid utang id');
  }
  if (input.amount == null || input.amount <= 0) {
    return fail('Payment amount must be greater than zero');
  }
  return run(() => utangService.addPayment(input));
}

export async function editUtang(
  id: number,
  input: UpdateUtang
): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid utang id');
  }
  return run(async () => {
    const existing = await utangService.findById(id);
    if (!existing) throw new Error('Utang not found');
    await utangService.update(id, input);
  });
}

export async function deleteUtang(id: number): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid utang id');
  }
  return run(async () => {
    const existing = await utangService.findById(id);
    if (!existing) throw new Error('Utang not found');
    await utangService.remove(id);
  });
}

export type { Utang };