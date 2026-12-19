import { getDatabase } from '../database';
import { TABLES } from '../config/db';
import type {
  Sale,
  NewSale,
  UpdateSale,
  SaleWithItems,
} from '../models/Sale';
import type { SaleItem, NewSaleItem } from '../models/SaleItem';
import type { Inventory } from '../models/Inventory';

/**
 * Service layer for the `sales` table.
 *
 * In addition to plain CRUD, `createWithItems` records a full sale
 * transaction atomically: it inserts the sale, its line items, deducts
 * each product's inventory, and writes matching OUT inventory movements
 * (referencing the sale) — all in one transaction so stock and the sales
 * ledger never drift apart.
 */

export interface SaleItemInput {
  product_id?: number | null;
  product_name: string;
  quantity: number;
  unit_price: number;
}

export interface CreateSaleWithItemsInput {
  sale: NewSale;
  items: SaleItemInput[];
}

export async function findAll(): Promise<Sale[]> {
  const db = await getDatabase();
  return db.getAllAsync<Sale>(`SELECT * FROM ${TABLES.sales} ORDER BY id DESC`);
}

export async function findById(id: number): Promise<Sale | null> {
  const db = await getDatabase();
  return db.getFirstAsync<Sale>(`SELECT * FROM ${TABLES.sales} WHERE id = ?`, [id]);
}

export async function findByTransactionNumber(
  transactionNumber: string
): Promise<Sale | null> {
  const db = await getDatabase();
  return db.getFirstAsync<Sale>(
    `SELECT * FROM ${TABLES.sales} WHERE transaction_number = ?`,
    [transactionNumber]
  );
}

export async function create(sale: NewSale): Promise<number> {
  const db = await getDatabase();
  const result = await db.runAsync(
    `INSERT INTO ${TABLES.sales}
       (transaction_number, transaction_date, customer_id, sale_type, payment_status,
        subtotal, discount, total_amount, created_by, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sale.transaction_number,
      sale.transaction_date ?? new Date().toISOString(),
      sale.customer_id ?? null,
      sale.sale_type ?? 'CASH',
      sale.payment_status ?? 'PAID',
      sale.subtotal ?? 0,
      sale.discount ?? 0,
      sale.total_amount ?? 0,
      sale.created_by ?? null,
      sale.remarks ?? null,
    ]
  );
  return result.lastInsertRowId;
}

export async function update(id: number, sale: UpdateSale): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE ${TABLES.sales}
       SET transaction_number = ?,
           transaction_date = ?,
           customer_id = ?,
           sale_type = ?,
           payment_status = ?,
           subtotal = ?,
           discount = ?,
           total_amount = ?,
           remarks = ?
     WHERE id = ?`,
    [
      sale.transaction_number ?? '',
      sale.transaction_date ?? new Date().toISOString(),
      sale.customer_id ?? null,
      sale.sale_type ?? 'CASH',
      sale.payment_status ?? 'PAID',
      sale.subtotal ?? 0,
      sale.discount ?? 0,
      sale.total_amount ?? 0,
      sale.remarks ?? null,
      id,
    ]
  );
}

export async function remove(id: number): Promise<void> {
  const db = await getDatabase();
  // sale_items cascade on delete; inventory/movement effects are NOT
  // reversed here. Reverse via an ADJUSTMENT movement if needed.
  await db.runAsync(`DELETE FROM ${TABLES.sales} WHERE id = ?`, [id]);
}

/**
 * Relationship-aware: returns a sale together with its line items.
 */
export async function findByIdWithItems(id: number): Promise<SaleWithItems | null> {
  const db = await getDatabase();
  const sale = await findById(id);
  if (!sale) return null;
  const items = await db.getAllAsync<SaleItem>(
    `SELECT * FROM ${TABLES.saleItems} WHERE sale_id = ? ORDER BY id ASC`,
    [id]
  );
  return { ...sale, items };
}

/**
 * Records a complete sale: the sale header, its items, and the stock
 * effects (deduct inventory + write OUT movements) — atomically.
 *
 * Totals are computed from the items when not provided:
 *   subtotal     = sum(quantity * unit_price)
 *   total_amount = subtotal - discount
 *
 * Returns the new sale id.
 */
export async function createWithItems(
  input: CreateSaleWithItemsInput
): Promise<number> {
  const db = await getDatabase();

  if (!input.items || input.items.length === 0) {
    throw new Error('A sale must have at least one item');
  }

  let newSaleId: number | null = null;

  await db.withTransactionAsync(async () => {
    // Compute totals from the provided items.
    const computedSubtotal = input.items.reduce(
      (sum, item) =>
        sum + Math.round(item.quantity * item.unit_price * 100) / 100,
      0
    );
    const discount = input.sale.discount ?? 0;
    const subtotal = input.sale.subtotal ?? computedSubtotal;
    const totalAmount = input.sale.total_amount ?? subtotal - discount;

    // Insert the sale header.
    const saleResult = await db.runAsync(
      `INSERT INTO ${TABLES.sales}
         (transaction_number, transaction_date, customer_id, sale_type, payment_status,
          subtotal, discount, total_amount, created_by, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.sale.transaction_number,
        input.sale.transaction_date ?? new Date().toISOString(),
        input.sale.customer_id ?? null,
        input.sale.sale_type ?? 'CASH',
        input.sale.payment_status ?? 'PAID',
        subtotal,
        discount,
        totalAmount,
        input.sale.created_by ?? null,
        input.sale.remarks ?? null,
      ]
    );
    const saleId = saleResult.lastInsertRowId;
    newSaleId = saleId;

    // Insert each line item and apply its stock effect.
    for (const item of input.items) {
      const itemSubtotal =
        Math.round(item.quantity * item.unit_price * 100) / 100;
      const product =
        item.product_id == null
          ? null
          : await db.getFirstAsync<{ cost_price: number }>(
              `SELECT cost_price FROM ${TABLES.products} WHERE id = ?`,
              [item.product_id]
            );
      if (item.product_id != null && !product) {
        throw new Error(`Product not found: ${item.product_name}`);
      }
      const unitCostCentavos =
        product == null ? null : Math.round(Number(product.cost_price) * 100);
      if (
        unitCostCentavos != null &&
        (!Number.isSafeInteger(unitCostCentavos) || unitCostCentavos < 0)
      ) {
        throw new Error(`Invalid product cost for ${item.product_name}`);
      }

      await db.runAsync(
        `INSERT INTO ${TABLES.saleItems}
           (sale_id, product_id, product_name, quantity, unit_price, subtotal,
            unit_cost_centavos)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          saleId,
          item.product_id ?? null,
          item.product_name,
          item.quantity,
          item.unit_price,
          itemSubtotal,
          unitCostCentavos,
        ]
      );

      // Deduct stock and record an OUT movement for linked products.
      if (item.product_id != null) {
        await db.runAsync(
          `INSERT INTO ${TABLES.inventory} (product_id, quantity, reorder_level)
           VALUES (?, 0, 0)
           ON CONFLICT(product_id) DO NOTHING`,
          [item.product_id]
        );

        const stockUpdate = await db.runAsync(
          `UPDATE ${TABLES.inventory}
             SET quantity = quantity - ?, updated_at = datetime('now')
           WHERE product_id = ? AND quantity >= ?`,
          [item.quantity, item.product_id, item.quantity]
        );
        if (stockUpdate.changes === 0) {
          const current = await db.getFirstAsync<Inventory>(
            `SELECT * FROM ${TABLES.inventory} WHERE product_id = ?`,
            [item.product_id]
          );
          throw new Error(
            `Not enough stock for ${item.product_name}. Available: ${current?.quantity ?? 0}`
          );
        }

        await db.runAsync(
          `INSERT INTO ${TABLES.inventoryMovements}
             (product_id, movement_type, quantity, reference_type, reference_id, remarks)
           VALUES (?, 'OUT', ?, 'sale', ?, ?)`,
          [
            item.product_id,
            item.quantity,
            saleId,
            `Sale ${input.sale.transaction_number}`,
          ]
        );
      }
    }

    return undefined;
  });

  if (newSaleId == null) throw new Error('Failed to record sale');
  return newSaleId;
}