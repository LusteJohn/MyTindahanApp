import { getDatabase } from '../database';
import { TABLES } from '../config/db';
import type { Expense, NewExpense } from '../models/Expense';

export async function findByDateRange(
  startDate: string,
  endDate: string
): Promise<Expense[]> {
  const db = await getDatabase();
  return db.getAllAsync<Expense>(
    `SELECT * FROM ${TABLES.expenses}
      WHERE date(expense_date) BETWEEN date(?) AND date(?)
      ORDER BY expense_date DESC, id DESC`,
    [startDate, endDate]
  );
}

export async function create(expense: NewExpense): Promise<number> {
  const db = await getDatabase();
  const result = await db.runAsync(
    `INSERT INTO ${TABLES.expenses}
       (expense_date, category, amount_centavos, note)
     VALUES (?, ?, ?, ?)`,
    [
      expense.expense_date,
      expense.category.trim(),
      expense.amount_centavos,
      expense.note?.trim() || null,
    ]
  );
  return result.lastInsertRowId;
}
