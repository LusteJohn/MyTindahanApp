import { getDatabase } from '../database';
import { TABLES } from '../config/db';
import type {
  SaleItem,
  NewSaleItem,
  UpdateSaleItem,
} from '../models/SaleItem';

/**
 * Service layer for the `sale_items` table.
 * CRUD for individual line items. The subtotal is computed from
 * quantity * unit_price when not supplied.
 */

export async function findAll(): Promise<SaleItem[]> {
  const db = await getDatabase();
  return db.getAllAsync<SaleItem>(`SELECT * FROM ${TABLES.saleItems} ORDER BY id ASC`);
}

export async function findBySale(saleId: number): Promise<SaleItem[]> {
  const db = await getDatabase();
  return db.getAllAsync<SaleItem>(
    `SELECT * FROM ${TABLES.saleItems} WHERE sale_id = ? ORDER BY id ASC`,
    [saleId]
  );
}

export async function findById(id: number): Promise<SaleItem | null> {
  const db = await getDatabase();
  return db.getFirstAsync<SaleItem>(
    `SELECT * FROM ${TABLES.saleItems} WHERE id = ?`,
    [id]
  );
}

export async function create(item: NewSaleItem): Promise<number> {
  const db = await getDatabase();
  const unitPrice = item.unit_price ?? 0;
  const subtotal = item.subtotal ?? item.quantity * unitPrice;
  const product =
    item.product_id == null || item.unit_cost_centavos !== undefined
      ? null
      : await db.getFirstAsync<{ cost_price: number }>(
          `SELECT cost_price FROM ${TABLES.products} WHERE id = ?`,
          [item.product_id]
        );
  const unitCostCentavos =
    item.unit_cost_centavos !== undefined
      ? item.unit_cost_centavos
      : product == null
        ? null
        : Math.round(Number(product.cost_price) * 100);
  if (
    unitCostCentavos != null &&
    (!Number.isSafeInteger(unitCostCentavos) || unitCostCentavos < 0)
  ) {
    throw new Error('Invalid sale item cost');
  }
  const result = await db.runAsync(
    `INSERT INTO ${TABLES.saleItems}
       (sale_id, product_id, product_name, quantity, unit_price, subtotal,
        unit_cost_centavos)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      item.sale_id,
      item.product_id ?? null,
      item.product_name,
      item.quantity,
      unitPrice,
      subtotal,
      unitCostCentavos,
    ]
  );
  return result.lastInsertRowId;
}

export async function update(id: number, item: UpdateSaleItem): Promise<void> {
  const db = await getDatabase();
  const existing = await findById(id);
  if (!existing) throw new Error('Sale item not found');
  const saleId = item.sale_id ?? existing.sale_id;
  const productId =
    item.product_id !== undefined ? item.product_id : existing.product_id;
  const quantity = item.quantity ?? existing.quantity;
  const unitPrice = item.unit_price ?? existing.unit_price;
  const subtotal = item.subtotal ?? quantity * unitPrice;
  let unitCostCentavos = item.unit_cost_centavos;
  if (unitCostCentavos === undefined) {
    unitCostCentavos = existing.unit_cost_centavos;
    if (productId != null && productId !== existing.product_id) {
      const product = await db.getFirstAsync<{ cost_price: number }>(
        `SELECT cost_price FROM ${TABLES.products} WHERE id = ?`,
        [productId]
      );
      if (!product) throw new Error('Product not found');
      unitCostCentavos = Math.round(Number(product.cost_price) * 100);
    }
  }
  if (
    unitCostCentavos != null &&
    (!Number.isSafeInteger(unitCostCentavos) || unitCostCentavos < 0)
  ) {
    throw new Error('Invalid sale item cost');
  }
  await db.runAsync(
    `UPDATE ${TABLES.saleItems}
       SET sale_id = ?,
           product_id = ?,
           product_name = ?,
           quantity = ?,
           unit_price = ?,
           subtotal = ?,
           unit_cost_centavos = ?
     WHERE id = ?`,
    [
      saleId,
      productId,
      item.product_name ?? existing.product_name,
      quantity,
      unitPrice,
      subtotal,
      unitCostCentavos,
      id,
    ]
  );
}

export async function remove(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM ${TABLES.saleItems} WHERE id = ?`, [id]);
}

/**
 * Recomputes a sale's subtotal and total_amount from its current line
 * items. `discount` is preserved. Returns the updated totals.
 */
export async function recomputeSaleTotals(saleId: number): Promise<{
  subtotal: number;
  total_amount: number;
}> {
  const db = await getDatabase();
  const items = await findBySale(saleId);
  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);

  const sale = await db.getFirstAsync<{ discount: number }>(
    `SELECT discount FROM ${TABLES.sales} WHERE id = ?`,
    [saleId]
  );
  const discount = sale?.discount ?? 0;
  const total_amount = subtotal - discount;

  await db.runAsync(
    `UPDATE ${TABLES.sales}
       SET subtotal = ?, total_amount = ?
     WHERE id = ?`,
    [subtotal, total_amount, saleId]
  );

  return { subtotal, total_amount };
}