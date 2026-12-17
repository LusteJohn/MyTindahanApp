import * as customerService from '../services/customerService';
import * as customerGroupService from '../services/customerGroupService';
import * as productService from '../services/productService';
import * as debtLedgerService from '../services/debtLedgerService';
import type {
  DebtAccountSummary,
  DebtCustomerLedger,
} from '../models/DebtLedger';
import type {
  CreateDebtInput,
  RecordDebtPaymentInput,
} from '../services/debtLedgerService';
import { fail, run, type ControllerResult } from './result';

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export async function listDebtAccounts(): Promise<
  ControllerResult<DebtAccountSummary[]>
> {
  return run(() => debtLedgerService.listAccounts());
}

export async function getCustomerLedger(
  customerId: number
): Promise<ControllerResult<DebtCustomerLedger>> {
  if (!Number.isInteger(customerId) || customerId <= 0) {
    return fail('Invalid customer id');
  }
  return run(() => debtLedgerService.findLedger(customerId));
}

export async function createDebt(
  input: CreateDebtInput
): Promise<ControllerResult<number>> {
  if (!Number.isInteger(input.customer_id) || input.customer_id <= 0) {
    return fail('Choose the customer responsible for this debt');
  }
  if (!['INDIVIDUAL', 'COMMON'].includes(input.debt_type)) {
    return fail('Debt type must be INDIVIDUAL or COMMON');
  }
  if (
    input.opening_balance_centavos != null &&
    (!Number.isInteger(input.opening_balance_centavos) ||
      input.opening_balance_centavos < 0)
  ) {
    return fail('Existing balance must be a non-negative amount in centavos');
  }
  if (
    input.obligation_date != null &&
    !isValidDateOnly(input.obligation_date.trim())
  ) {
    return fail('Debt date must use a valid YYYY-MM-DD date');
  }
  if ((input.source_reference?.length ?? 0) > 100) {
    return fail('Source/reference cannot exceed 100 characters');
  }
  if ((input.description?.length ?? 0) > 280) {
    return fail('Debt note cannot exceed 280 characters');
  }
  const items = input.items ?? [];
  if (
    items.length === 0 &&
    (!Number.isInteger(input.opening_balance_centavos) ||
      (input.opening_balance_centavos ?? 0) <= 0)
  ) {
    return fail('Choose products or enter an existing balance');
  }
  if (
    items.some(
      (item) =>
        !Number.isInteger(item.product_id) ||
        item.product_id <= 0 ||
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0
    )
  ) {
    return fail('Each product must have a valid quantity');
  }

  return run(async () => {
    const customer = await customerService.findById(input.customer_id);
    if (!customer || customer.status !== 'active') {
      throw new Error('Select an active customer');
    }

    for (const item of items) {
      const product = await productService.findById(item.product_id);
      if (!product || product.status !== 'active') {
        throw new Error('A selected product is no longer available');
      }
    }

    if (input.debt_type === 'COMMON') {
      const groupId = input.group_id;
      if (typeof groupId !== 'number' || !Number.isInteger(groupId) || groupId <= 0) {
        throw new Error('Choose a customer group for a common debt');
      }
      const group = await customerGroupService.findById(groupId);
      if (!group) throw new Error('The selected customer group was not found');
      const members = await customerGroupService.findCustomersByGroup(
        groupId
      );
      if (members.length === 0) {
        throw new Error('The selected group has no members');
      }
      if (!members.some((member) => member.id === input.customer_id)) {
        throw new Error('The responsible customer must belong to the selected group');
      }
    }

    return debtLedgerService.createObligation(input);
  });
}

export async function recordDebtPayment(
  input: RecordDebtPaymentInput
): Promise<ControllerResult<number>> {
  if (!Number.isInteger(input.customer_id) || input.customer_id <= 0) {
    return fail('Invalid customer id');
  }
  if (!Number.isInteger(input.amount_centavos) || input.amount_centavos <= 0) {
    return fail('Payment must be greater than ₱0.00');
  }
  if ((input.external_reference?.length ?? 0) > 100) {
    return fail('Payment reference cannot exceed 100 characters');
  }
  if ((input.remarks?.length ?? 0) > 280) {
    return fail('Payment note cannot exceed 280 characters');
  }
  if (
    input.strategy === 'BY_DATE' &&
    (!Number.isInteger(input.target_obligation_id) ||
      (input.target_obligation_id ?? 0) <= 0)
  ) {
    return fail('Choose a debt date');
  }
  if (
    input.strategy === 'BY_PRODUCT' &&
    (!Number.isInteger(input.target_item_id) || (input.target_item_id ?? 0) <= 0)
  ) {
    return fail('Choose a product');
  }

  return run(() => debtLedgerService.recordPayment(input));
}
