import * as saleService from '../services/saleService';
import * as productService from '../services/productService';
import * as customerService from '../services/customerService';
import type {
  Sale,
  NewSale,
  UpdateSale,
  SaleWithItems,
} from '../models/Sale';
import type { CreateSaleWithItemsInput } from '../services/saleService';
import { fail, run, type ControllerResult } from './result';

/**
 * Controller for the `sales` table.
 *
 * Primary operation is `checkout`, which records a full sale (header +
 * items + stock deduction) atomically via the service layer.
 */

const SALE_TYPES = ['CASH', 'CREDIT'];
const PAYMENT_STATUSES = ['UNPAID', 'PARTIAL', 'PAID'];

export async function listSales(): Promise<ControllerResult<Sale[]>> {
  return run(() => saleService.findAll());
}

export async function getSale(id: number): Promise<ControllerResult<Sale>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid sale id');
  }
  return run(async () => {
    const sale = await saleService.findById(id);
    if (!sale) throw new Error('Sale not found');
    return sale;
  });
}

/** Returns a sale together with its line items. */
export async function getSaleWithItems(
  id: number
): Promise<ControllerResult<SaleWithItems>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid sale id');
  }
  return run(async () => {
    const sale = await saleService.findByIdWithItems(id);
    if (!sale) throw new Error('Sale not found');
    return sale;
  });
}

/**
 * Records a complete sale atomically (items + stock deduction + OUT
 * movements). Returns the new sale id.
 */
export async function checkout(
  input: CreateSaleWithItemsInput
): Promise<ControllerResult<number>> {
  if (!input.sale.transaction_number?.trim()) {
    return fail('Transaction number is required');
  }
  if (input.sale.sale_type && !SALE_TYPES.includes(input.sale.sale_type)) {
    return fail('sale_type must be CASH or CREDIT');
  }
  if (
    input.sale.payment_status &&
    !PAYMENT_STATUSES.includes(input.sale.payment_status)
  ) {
    return fail('payment_status must be UNPAID, PARTIAL, or PAID');
  }
  if (
    input.sale.customer_id != null &&
    (input.sale.sale_type ?? 'CASH') !== 'CASH'
  ) {
    return fail('Customer-linked credit sales must be recorded in Utang');
  }
  if (!input.items || input.items.length === 0) {
    return fail('A sale must have at least one item');
  }

  return run(async () => {
    if (input.sale.customer_id != null) {
      const customer = await customerService.findById(input.sale.customer_id);
      if (!customer || customer.status !== 'active') {
        throw new Error('Selected customer is not available');
      }
    }

    const existing = await saleService.findByTransactionNumber(
      input.sale.transaction_number
    );
    if (existing) throw new Error('Transaction number already exists');

    // Validate product references up front for clearer errors.
    for (const item of input.items) {
      if (!item.product_name?.trim()) {
        throw new Error('Each item requires a product name');
      }
      if (item.quantity == null || item.quantity <= 0) {
        throw new Error('Item quantity must be greater than zero');
      }
      if (item.product_id != null) {
        const product = await productService.findById(item.product_id);
        if (!product) throw new Error('Referenced product not found');
      }
    }

    return saleService.createWithItems(input);
  });
}

export async function addSale(input: NewSale): Promise<ControllerResult<number>> {
  if (!input.transaction_number?.trim()) return fail('Transaction number is required');
  return run(async () => {
    const existing = await saleService.findByTransactionNumber(input.transaction_number);
    if (existing) throw new Error('Transaction number already exists');
    return saleService.create(input);
  });
}

export async function editSale(
  id: number,
  input: UpdateSale
): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid sale id');
  }
  return run(async () => {
    const existing = await saleService.findById(id);
    if (!existing) throw new Error('Sale not found');
    await saleService.update(id, input);
  });
}

export async function deleteSale(id: number): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid sale id');
  }
  return run(async () => {
    const existing = await saleService.findById(id);
    if (!existing) throw new Error('Sale not found');
    // Cascades to sale_items. Stock effects are not reversed automatically.
    await saleService.remove(id);
  });
}

export type { Sale };