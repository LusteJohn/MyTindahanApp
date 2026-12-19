import { getDatabase } from '../database';
import { TABLES } from '../config/db';
import type {
  DebtAccountSummary,
  DebtCustomerLedger,
  DebtObligation,
  DebtObligationItemBalance,
  DebtPaymentHistory,
  DebtPaymentStrategy,
} from '../models/DebtLedger';

export interface CreateDebtInput {
  customer_id: number;
  debt_type: 'INDIVIDUAL' | 'COMMON';
  group_id?: number | null;
  description?: string | null;
  source_reference?: string | null;
  obligation_date?: string;
  items?: { product_id: number; quantity: number }[];
  opening_balance_centavos?: number;
  created_by?: number | null;
}

export interface RecordDebtPaymentInput {
  customer_id: number;
  amount_centavos: number;
  strategy: DebtPaymentStrategy;
  target_obligation_id?: number;
  target_item_id?: number;
  payment_date?: string;
  external_reference?: string | null;
  remarks?: string | null;
  recorded_by?: number | null;
}

interface PayableItem {
  id: number;
  obligation_id: number;
  product_id: number | null;
  line_total_centavos: number;
  remaining_centavos: number;
  obligation_date: string;
}

export async function listAccounts(): Promise<DebtAccountSummary[]> {
  const db = await getDatabase();
  return db.getAllAsync<DebtAccountSummary>(
    `SELECT a.id, a.customer_id, c.customer_code, c.first_name, c.last_name, c.contact_number,
            COALESCE((
              SELECT MAX(0,
                COALESCE(SUM(o.total_centavos), 0) -
                COALESCE((
                  SELECT SUM(p.amount_centavos)
                    FROM ${TABLES.debtPayments} p
                   WHERE p.debt_account_id = a.id
                ), 0)
              )
                FROM ${TABLES.debtObligations} o
               WHERE o.debt_account_id = a.id
            ), 0) AS outstanding_centavos,
            (SELECT COUNT(*) FROM ${TABLES.debtObligations} o
              WHERE o.debt_account_id = a.id) AS obligation_count,
            (SELECT MAX(o.obligation_date) FROM ${TABLES.debtObligations} o
              WHERE o.debt_account_id = a.id) AS last_obligation_date,
            COALESCE((
              SELECT SUM(MAX(0,
                o.total_centavos - COALESCE((
                  SELECT SUM(pa.amount_centavos)
                    FROM ${TABLES.paymentAllocations} pa
                   WHERE pa.obligation_id = o.id
                ), 0)
              ))
                FROM ${TABLES.debtObligations} o
               WHERE o.debt_account_id = a.id
                 AND o.due_date IS NOT NULL
                 AND date(o.due_date) < date('now', 'localtime')
            ), 0) AS overdue_centavos,
            COALESCE((
              SELECT SUM(MAX(0,
                o.total_centavos - COALESCE((
                  SELECT SUM(pa.amount_centavos)
                    FROM ${TABLES.paymentAllocations} pa
                   WHERE pa.obligation_id = o.id
                ), 0)
              ))
                FROM ${TABLES.debtObligations} o
               WHERE o.debt_account_id = a.id
                 AND o.due_date IS NOT NULL
                 AND date(o.due_date) BETWEEN date('now', 'localtime')
                                            AND date('now', 'localtime', '+14 days')
            ), 0) AS upcoming_due_centavos,
            (SELECT MIN(o.due_date) FROM ${TABLES.debtObligations} o
              WHERE o.debt_account_id = a.id
                AND o.due_date IS NOT NULL
                AND date(o.due_date) BETWEEN date('now', 'localtime')
                                           AND date('now', 'localtime', '+14 days')
                AND MAX(0, o.total_centavos - COALESCE((
                  SELECT SUM(pa.amount_centavos)
                    FROM ${TABLES.paymentAllocations} pa
                   WHERE pa.obligation_id = o.id
                ), 0)) > 0) AS upcoming_due_date,
            (SELECT MIN(o.due_date) FROM ${TABLES.debtObligations} o
              WHERE o.debt_account_id = a.id
                AND o.due_date IS NOT NULL
                AND MAX(0, o.total_centavos - COALESCE((
                  SELECT SUM(pa.amount_centavos)
                    FROM ${TABLES.paymentAllocations} pa
                   WHERE pa.obligation_id = o.id
                ), 0)) > 0) AS next_due_date,
            (SELECT MIN(o.obligation_date) FROM ${TABLES.debtObligations} o
              WHERE o.debt_account_id = a.id
                AND MAX(0, o.total_centavos - COALESCE((
                  SELECT SUM(pa.amount_centavos)
                    FROM ${TABLES.paymentAllocations} pa
                   WHERE pa.obligation_id = o.id
                ), 0)) > 0) AS oldest_unpaid_date,
            MAX(
              COALESCE((SELECT MAX(o.created_at)
                          FROM ${TABLES.debtObligations} o
                         WHERE o.debt_account_id = a.id), ''),
              COALESCE((SELECT MAX(p.payment_date)
                          FROM ${TABLES.debtPayments} p
                         WHERE p.debt_account_id = a.id), '')
            ) AS last_activity_date
       FROM ${TABLES.debtAccounts} a
       INNER JOIN ${TABLES.customers} c ON c.id = a.customer_id
      ORDER BY outstanding_centavos DESC, c.first_name ASC, c.last_name ASC`
  );
}

export async function findLedger(customerId: number): Promise<DebtCustomerLedger> {
  const db = await getDatabase();
  const account = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM ${TABLES.debtAccounts} WHERE customer_id = ?`,
    [customerId]
  );

  if (!account) {
    return {
      customer_id: customerId,
      debt_account_id: null,
      outstanding_centavos: 0,
      obligations: [],
      items: [],
      payments: [],
    };
  }

  const obligationRows = await db.getAllAsync<
    Omit<DebtObligation, 'participants'>
  >(
    `SELECT o.*,
            COALESCE(SUM(pa.amount_centavos), 0) AS paid_centavos,
            MAX(0, o.total_centavos - COALESCE(SUM(pa.amount_centavos), 0))
              AS remaining_centavos
       FROM ${TABLES.debtObligations} o
       LEFT JOIN ${TABLES.paymentAllocations} pa ON pa.obligation_id = o.id
      WHERE o.debt_account_id = ?
      GROUP BY o.id
      ORDER BY o.obligation_date DESC, o.id DESC`,
    [account.id]
  );
  const obligations: DebtObligation[] = obligationRows.map((obligation) => ({
    ...obligation,
    participants: [],
  }));

  const participantRows = await db.getAllAsync<{
    obligation_id: number;
    customer_name: string;
  }>(
    `SELECT gm.obligation_id, gm.customer_name
       FROM ${TABLES.debtGroupMembers} gm
       INNER JOIN ${TABLES.debtObligations} o ON o.id = gm.obligation_id
      WHERE o.debt_account_id = ?
      ORDER BY gm.id ASC`,
    [account.id]
  );
  const participantsByObligation = new Map<number, string[]>();
  for (const row of participantRows) {
    const names = participantsByObligation.get(row.obligation_id) ?? [];
    names.push(row.customer_name);
    participantsByObligation.set(row.obligation_id, names);
  }
  for (const obligation of obligations) {
    obligation.participants =
      participantsByObligation.get(obligation.id) ?? [];
  }

  const items = await db.getAllAsync<DebtObligationItemBalance>(
    `SELECT i.id, i.obligation_id, o.reference_number, o.debt_type,
            o.obligation_date, i.product_id, i.product_name,
            MAX(p.image_uri) AS image_uri, i.quantity,
            i.unit_price_centavos, i.line_total_centavos,
            COALESCE(SUM(pa.amount_centavos), 0) AS paid_centavos,
            MAX(0, i.line_total_centavos - COALESCE(SUM(pa.amount_centavos), 0))
              AS remaining_centavos
       FROM ${TABLES.debtObligationItems} i
       INNER JOIN ${TABLES.debtObligations} o ON o.id = i.obligation_id
       LEFT JOIN ${TABLES.products} p ON p.id = i.product_id
       LEFT JOIN ${TABLES.paymentAllocations} pa ON pa.obligation_item_id = i.id
      WHERE o.debt_account_id = ?
      GROUP BY i.id
      ORDER BY o.obligation_date DESC, o.id DESC, i.id ASC`,
    [account.id]
  );

  const payments = await db.getAllAsync<DebtPaymentHistory>(
    `SELECT p.id, p.amount_centavos, p.payment_date, p.remarks,
            p.external_reference,
            (
              SELECT GROUP_CONCAT(
                i.product_name || ' ₱' ||
                printf('%.2f', pa.amount_centavos / 100.0),
                ', '
              )
                FROM ${TABLES.paymentAllocations} pa
                INNER JOIN ${TABLES.debtObligationItems} i
                  ON i.id = pa.obligation_item_id
               WHERE pa.payment_id = p.id
            ) AS allocation_summary
       FROM ${TABLES.debtPayments} p
      WHERE p.debt_account_id = ?
      ORDER BY p.payment_date DESC, p.id DESC`,
    [account.id]
  );

  const outstanding = obligations.reduce(
    (sum, obligation) => sum + obligation.remaining_centavos,
    0
  );

  return {
    customer_id: customerId,
    debt_account_id: account.id,
    outstanding_centavos: outstanding,
    obligations,
    items,
    payments,
  };
}

export async function createObligation(input: CreateDebtInput): Promise<number> {
  const requestedItems = input.items ?? [];
  const openingBalance = input.opening_balance_centavos ?? 0;
  if (!Number.isInteger(openingBalance) || openingBalance < 0) {
    throw new Error('Existing balance must be a non-negative amount in centavos');
  }
  if (
    requestedItems.length === 0 &&
    (!Number.isInteger(openingBalance) || openingBalance <= 0)
  ) {
    throw new Error('Choose at least one product');
  }

  const db = await getDatabase();
  let newObligationId: number | null = null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR IGNORE INTO ${TABLES.debtAccounts} (customer_id) VALUES (?)`,
      [input.customer_id]
    );
    const account = await db.getFirstAsync<{ id: number }>(
      `SELECT id FROM ${TABLES.debtAccounts} WHERE customer_id = ?`,
      [input.customer_id]
    );
    if (!account) throw new Error('Failed to create debt account');

    const selectedProducts: {
      productId: number | null;
      productName: string;
      quantity: number;
      unitPriceCentavos: number;
      lineTotalCentavos: number;
    }[] = [];
    for (const requestedItem of requestedItems) {
      if (!Number.isFinite(requestedItem.quantity) || requestedItem.quantity <= 0) {
        throw new Error('Product quantity must be greater than zero');
      }
      const product = await db.getFirstAsync<{
        id: number;
        product_name: string;
        selling_price: number;
        status: string;
      }>(
        `SELECT id, product_name, selling_price, status
           FROM ${TABLES.products} WHERE id = ?`,
        [requestedItem.product_id]
      );
      if (!product || product.status !== 'active') {
        throw new Error('A selected product is no longer available');
      }
      const unitPriceCentavos = Math.round(product.selling_price * 100);
      selectedProducts.push({
        productId: product.id,
        productName: product.product_name,
        quantity: requestedItem.quantity,
        unitPriceCentavos,
        lineTotalCentavos: Math.round(
          unitPriceCentavos * requestedItem.quantity
        ),
      });
    }

    if (openingBalance > 0) {
      selectedProducts.push({
        productId: null,
        productName: 'Opening balance',
        quantity: 1,
        unitPriceCentavos: openingBalance,
        lineTotalCentavos: openingBalance,
      });
    }

    const totalCentavos = selectedProducts.reduce(
      (sum, item) => sum + item.lineTotalCentavos,
      0
    );
    const draftReference =
      `DRAFT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const obligationKind =
      requestedItems.length === 0 && openingBalance > 0
        ? 'OPENING_BALANCE'
        : 'PURCHASE';
    const obligationResult = await db.runAsync(
      `INSERT INTO ${TABLES.debtObligations}
         (debt_account_id, reference_number, debt_type, group_id, description,
          source_reference, obligation_kind, obligation_date, total_centavos, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        account.id,
        draftReference,
        input.debt_type,
        input.debt_type === 'COMMON' ? input.group_id ?? null : null,
        input.description?.trim() || null,
        input.source_reference?.trim() || null,
        obligationKind,
        input.obligation_date?.trim() || new Date().toISOString(),
        totalCentavos,
        input.created_by ?? null,
      ]
    );
    const obligationId = obligationResult.lastInsertRowId;
    newObligationId = obligationId;

    const referenceNumber = `CR-${String(obligationId).padStart(6, '0')}`;
    await db.runAsync(
      `UPDATE ${TABLES.debtObligations} SET reference_number = ? WHERE id = ?`,
      [referenceNumber, obligationId]
    );

    for (const item of selectedProducts) {
      await db.runAsync(
        `INSERT INTO ${TABLES.debtObligationItems}
           (obligation_id, product_id, product_name, quantity,
            unit_price_centavos, line_total_centavos)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          obligationId,
          item.productId,
          item.productName,
          item.quantity,
          item.unitPriceCentavos,
          item.lineTotalCentavos,
        ]
      );

      if (item.productId != null) {
        await db.runAsync(
          `INSERT INTO ${TABLES.inventory} (product_id, quantity, reorder_level)
           VALUES (?, 0, 0)
           ON CONFLICT(product_id) DO NOTHING`,
          [item.productId]
        );
        const current = await db.getFirstAsync<{ quantity: number }>(
          `SELECT quantity FROM ${TABLES.inventory} WHERE product_id = ?`,
          [item.productId]
        );
        if (!current) throw new Error('Failed to load product stock');

        await db.runAsync(
          `UPDATE ${TABLES.inventory}
              SET quantity = ?, updated_at = datetime('now')
            WHERE product_id = ?`,
          [current.quantity - item.quantity, item.productId]
        );
        await db.runAsync(
          `INSERT INTO ${TABLES.inventoryMovements}
             (product_id, movement_type, quantity, reference_type, reference_id, remarks)
           VALUES (?, 'OUT', ?, 'debt_obligation', ?, ?)`,
          [
            item.productId,
            item.quantity,
            obligationId,
            `Credit sale ${referenceNumber}`,
          ]
        );
      }
    }

    if (input.debt_type === 'COMMON') {
      const members = await db.getAllAsync<{
        customer_id: number;
        first_name: string;
        last_name: string;
      }>(
        `SELECT c.id AS customer_id, c.first_name, c.last_name
           FROM ${TABLES.customerGroupMembers} gm
           INNER JOIN ${TABLES.customers} c ON c.id = gm.customer_id
          WHERE gm.group_id = ?
          ORDER BY c.first_name ASC, c.last_name ASC`,
        [input.group_id ?? 0]
      );
      if (members.length === 0) throw new Error('The selected group has no members');
      for (const member of members) {
        await db.runAsync(
          `INSERT INTO ${TABLES.debtGroupMembers}
             (obligation_id, customer_id, customer_name)
           VALUES (?, ?, ?)`,
          [
            obligationId,
            member.customer_id,
            `${member.first_name} ${member.last_name}`.trim(),
          ]
        );
      }
    }
  });

  if (newObligationId == null) throw new Error('Failed to create debt');
  return newObligationId;
}

export async function recordPayment(
  input: RecordDebtPaymentInput
): Promise<number> {
  if (!Number.isInteger(input.amount_centavos) || input.amount_centavos <= 0) {
    throw new Error('Payment amount must be greater than zero');
  }

  const db = await getDatabase();
  let paymentId: number | null = null;

  await db.withTransactionAsync(async () => {
    const account = await db.getFirstAsync<{ id: number }>(
      `SELECT id FROM ${TABLES.debtAccounts} WHERE customer_id = ?`,
      [input.customer_id]
    );
    if (!account) throw new Error('No debt account found for this customer');

    const payableItems = await db.getAllAsync<PayableItem>(
      `SELECT i.id, i.obligation_id, i.product_id, i.line_total_centavos,
              o.obligation_date,
              MAX(0, i.line_total_centavos - COALESCE(SUM(pa.amount_centavos), 0))
                AS remaining_centavos
         FROM ${TABLES.debtObligationItems} i
         INNER JOIN ${TABLES.debtObligations} o ON o.id = i.obligation_id
         LEFT JOIN ${TABLES.paymentAllocations} pa ON pa.obligation_item_id = i.id
        WHERE o.debt_account_id = ?
        GROUP BY i.id
       HAVING remaining_centavos > 0
        ORDER BY o.obligation_date ASC, o.id ASC, i.id ASC`,
      [account.id]
    );
    const outstanding = payableItems.reduce(
      (sum, item) => sum + item.remaining_centavos,
      0
    );
    if (input.amount_centavos > outstanding) {
      throw new Error('Payment exceeds the customer’s remaining balance');
    }

    let priorityItems: PayableItem[] = [];
    if (input.strategy === 'BY_DATE') {
      if (!input.target_obligation_id) {
        throw new Error('Choose a debt date to apply this payment to');
      }
      priorityItems = payableItems.filter(
        (item) => item.obligation_id === input.target_obligation_id
      );
      if (priorityItems.length === 0) {
        throw new Error('The selected debt has no remaining balance');
      }
    } else if (input.strategy === 'BY_PRODUCT') {
      if (!input.target_item_id) {
        throw new Error('Choose a product to apply this payment to');
      }
      priorityItems = payableItems.filter(
        (item) => item.id === input.target_item_id
      );
      if (priorityItems.length === 0) {
        throw new Error('The selected product has no remaining balance');
      }
    } else if (input.strategy !== 'OLDEST_FIRST') {
      throw new Error('Unsupported payment allocation strategy');
    }

    const prioritizedIds = new Set(priorityItems.map((item) => item.id));
    const orderedItems = [
      ...priorityItems,
      ...payableItems.filter((item) => !prioritizedIds.has(item.id)),
    ];

    const result = await db.runAsync(
      `INSERT INTO ${TABLES.debtPayments}
         (debt_account_id, amount_centavos, payment_date, external_reference,
          remarks, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        account.id,
        input.amount_centavos,
        input.payment_date ?? new Date().toISOString(),
        input.external_reference?.trim() || null,
        input.remarks ?? null,
        input.recorded_by ?? null,
      ]
    );
    paymentId = result.lastInsertRowId;

    let remainingPayment = input.amount_centavos;
    for (const item of orderedItems) {
      if (remainingPayment === 0) break;
      const allocation = Math.min(remainingPayment, item.remaining_centavos);
      await db.runAsync(
        `INSERT INTO ${TABLES.paymentAllocations}
           (payment_id, obligation_id, obligation_item_id, amount_centavos)
         VALUES (?, ?, ?, ?)`,
        [paymentId, item.obligation_id, item.id, allocation]
      );
      remainingPayment -= allocation;
    }
    if (remainingPayment !== 0) {
      throw new Error('Payment could not be fully allocated');
    }
  });

  if (paymentId == null) throw new Error('Failed to record payment');
  return paymentId;
}
