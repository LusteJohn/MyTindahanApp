import * as expenseService from '../services/expenseService';
import type { Expense, NewExpense } from '../models/Expense';
import { fail, run, type ControllerResult } from './result';

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export async function listExpensesByDateRange(
  startDate: string,
  endDate: string
): Promise<ControllerResult<Expense[]>> {
  if (!isDateKey(startDate) || !isDateKey(endDate)) {
    return fail('Expense range must use valid YYYY-MM-DD dates');
  }
  if (startDate > endDate) return fail('Start date must not be after end date');
  return run(() => expenseService.findByDateRange(startDate, endDate));
}

export async function addExpense(
  input: NewExpense
): Promise<ControllerResult<number>> {
  if (!isDateKey(input.expense_date)) return fail('Expense date is invalid');
  if (!input.category?.trim()) return fail('Expense category is required');
  if (
    !Number.isSafeInteger(input.amount_centavos) ||
    input.amount_centavos <= 0
  ) {
    return fail('Expense amount must be greater than zero');
  }
  return run(() => expenseService.create(input));
}
