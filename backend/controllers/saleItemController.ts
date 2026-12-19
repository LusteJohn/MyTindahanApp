import * as saleItemService from '../services/saleItemService';
import * as saleService from '../services/saleService';
import * as productService from '../services/productService';
import type {
  SaleItem,
  NewSaleItem,
  UpdateSaleItem,
} from '../models/SaleItem';
import { fail, run, type ControllerResult } from './result';

/**
 * Controller for the `sale_items` table.
 * Validates the parent sale (and optional product) and keeps the
 * parent sale's totals in sync after item changes.
 */

export async function listItems(): Promise<ControllerResult<SaleItem[]>> {
  return run(() => saleItemService.findAll());
}

export async function listItemsBySale(
  saleId: number
): Promise<ControllerResult<SaleItem[]>> {
  if (!Number.isInteger(saleId) || saleId <= 0) {
    return fail('Invalid sale id');
  }
  return run(() => saleItemService.findBySale(saleId));
}

export async function getItem(id: number): Promise<ControllerResult<SaleItem>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid item id');
  }
  return run(async () => {
    const item = await saleItemService.findById(id);
    if (!item) throw new Error('Sale item not found');
    return item;
  });
}

export async function addItem(
  input: NewSaleItem
): Promise<ControllerResult<number>> {
  if (!Number.isInteger(input.sale_id) || input.sale_id <= 0) {
    return fail('Invalid sale id');
  }
  if (!input.product_name?.trim()) return fail('Product name is required');
  if (input.quantity == null || input.quantity <= 0) {
    return fail('Quantity must be greater than zero');
  }
  if (
    input.unit_cost_centavos != null &&
    (!Number.isSafeInteger(input.unit_cost_centavos) ||
      input.unit_cost_centavos < 0)
  ) {
    return fail('Unit cost must be a non-negative integer number of centavos');
  }

  return run(async () => {
    const sale = await saleService.findById(input.sale_id);
    if (!sale) throw new Error('Sale not found');

    if (input.product_id != null) {
      const product = await productService.findById(input.product_id);
      if (!product) throw new Error('Product not found');
    }

    const newId = await saleItemService.create(input);
    // Keep the parent sale's totals consistent.
    await saleItemService.recomputeSaleTotals(input.sale_id);
    return newId;
  });
}

export async function editItem(
  id: number,
  input: UpdateSaleItem
): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid item id');
  }
  if (
    input.unit_cost_centavos != null &&
    (!Number.isSafeInteger(input.unit_cost_centavos) ||
      input.unit_cost_centavos < 0)
  ) {
    return fail('Unit cost must be a non-negative integer number of centavos');
  }
  return run(async () => {
    const existing = await saleItemService.findById(id);
    if (!existing) throw new Error('Sale item not found');
    if (input.product_id != null) {
      const product = await productService.findById(input.product_id);
      if (!product) throw new Error('Product not found');
    }
    await saleItemService.update(id, input);
    await saleItemService.recomputeSaleTotals(existing.sale_id);
  });
}

export async function deleteItem(id: number): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid item id');
  }
  return run(async () => {
    const existing = await saleItemService.findById(id);
    if (!existing) throw new Error('Sale item not found');
    await saleItemService.remove(id);
    await saleItemService.recomputeSaleTotals(existing.sale_id);
  });
}

export type { SaleItem };