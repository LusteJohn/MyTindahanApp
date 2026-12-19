import * as purchaseOrderService from '../services/purchaseOrderService';
import * as productService from '../services/productService';
import * as supplierService from '../services/supplierService';
import type {
  PurchaseOrder,
  NewPurchaseOrder,
  UpdatePurchaseOrder,
} from '../models/PurchaseOrder';
import { fail, run, type ControllerResult } from './result';
import type { CreatePurchaseOrderWithItemsInput } from '../services/purchaseOrderService';

/**
 * Controller for the `purchase_orders` table.
 */

export async function listPurchaseOrders(): Promise<
  ControllerResult<PurchaseOrder[]>
> {
  return run(() => purchaseOrderService.findAll());
}

export async function getPurchaseOrder(
  id: number
): Promise<ControllerResult<PurchaseOrder>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid purchase order id');
  }
  return run(async () => {
    const order = await purchaseOrderService.findById(id);
    if (!order) throw new Error('Purchase order not found');
    return order;
  });
}

export async function addPurchaseOrder(
  input: NewPurchaseOrder
): Promise<ControllerResult<number>> {
  if (!input.order_number?.trim()) return fail('Order number is required');
  return run(async () => {
    if (input.supplier_id != null) {
      const supplier = await supplierService.findById(input.supplier_id);
      if (!supplier) throw new Error('Supplier not found');
    }
    const existing = await purchaseOrderService.findByOrderNumber(input.order_number);
    if (existing) throw new Error('Order number already exists');
    return purchaseOrderService.create(input);
  });
}

export async function addPurchaseOrderWithItems(
  input: CreatePurchaseOrderWithItemsInput
): Promise<ControllerResult<number>> {
  if (!input.order.order_number?.trim()) {
    return fail('Order number is required');
  }
  if (input.order.supplier_id != null && (
    !Number.isInteger(input.order.supplier_id) ||
    input.order.supplier_id <= 0
  )) {
    return fail('Invalid supplier id');
  }
  if (input.items.length === 0) {
    return fail('A purchase order must have at least one item');
  }
  if (
    input.items.some(
      (item) =>
        !Number.isInteger(item.product_id) ||
        item.product_id <= 0 ||
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        !Number.isFinite(item.cost_price) ||
        item.cost_price < 0
    )
  ) {
    return fail('Purchase order items need valid products, quantities, and costs');
  }

  return run(async () => {
    if (input.order.supplier_id != null) {
      const supplier = await supplierService.findById(input.order.supplier_id);
      if (!supplier) throw new Error('Supplier not found');
    }

    const existing = await purchaseOrderService.findByOrderNumber(
      input.order.order_number
    );
    if (existing) throw new Error('Order number already exists');

    const products = await Promise.all(
      input.items.map((item) => productService.findById(item.product_id))
    );
    if (products.some((product) => product == null)) {
      throw new Error('One or more products could not be found');
    }

    return purchaseOrderService.createWithItems(input);
  });
}

export async function editPurchaseOrder(
  id: number,
  input: UpdatePurchaseOrder
): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid purchase order id');
  }
  return run(async () => {
    const existing = await purchaseOrderService.findById(id);
    if (!existing) throw new Error('Purchase order not found');
    await purchaseOrderService.update(id, input);
  });
}

export async function deletePurchaseOrder(
  id: number
): Promise<ControllerResult<void>> {
  if (!Number.isInteger(id) || id <= 0) {
    return fail('Invalid purchase order id');
  }
  return run(async () => {
    const existing = await purchaseOrderService.findById(id);
    if (!existing) throw new Error('Purchase order not found');
    await purchaseOrderService.remove(id);
  });
}

export type { PurchaseOrder };