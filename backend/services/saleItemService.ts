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
  const result = await db.runAsync(
    `INSERT INTO ${TABLES.saleItems}
       (sale_id, product_id, product_name, quantity, unit_price, subtotal)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      item.sale_id,
      item.product_id ?? null,
      item.product_name,
      item.quantity,
      unitPrice,
      subtotal,
    ]
  );
  return result.lastInsertRowId;
}

export async function update(id: number, item: UpdateSaleItem): Promise<void> {
  const db = await getDatabase();
  const unitPrice = item.unit_price ?? 0;
  const subtotal =
    item.subtotal ?? (item.quantity !== undefined ? item.quantity * unitPrice : 0);
  await db.runAsync(
    `UPDATE ${TABLES.saleItems}
       SET sale_id = ?,
           product_id = ?,
           product_name = ?,
           quantity = ?,
           unit_price = ?,
           subtotal = ?
     WHERE id = ?`,
    [
      item.sale_id ?? 0,
      item.product_id ?? null,
      item.product_name ?? '',
      item.quantity ?? 0,
      unitPrice,
      subtotal,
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