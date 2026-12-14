import type { SQLiteDatabase } from 'expo-sqlite';

import { DATABASE_VERSION, dbConfig, openDatabase } from './config/db';

/**
 * Schema for the Customer Management + Products & Stocks modules.
 *
 * Tables:
 *  - users                  Store owner and authorized staff accounts
 *  - customers              Customer information
 *  - customer_groups        Groups of customers (family, neighbors, ...)
 *  - customer_group_members Connect customers to their respective groups
 *  - categories             Product categories
 *  - products               Products sold by the store
 *  - inventory              Current stock levels per product
 *  - inventory_movements    Stock In / Out / Adjustment history
 *  - suppliers              Product suppliers
 *  - purchase_orders        Purchase orders placed to suppliers
 *  - purchase_order_items   Line items belonging to a purchase order
 *  - sales                  Buy & sell transactions (cash/credit)
 *  - sale_items             Line items belonging to a sale
 *  - utangs                 Debts / credit (individual, shared, common)
 *  - utang_participants     Who owes what share of an utang
 *  - utang_payments         Partial payment log for an utang
 */

export const CREATE_USERS_TABLE = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  username      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'staff',
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
`;

export const CREATE_CUSTOMERS_TABLE = `
CREATE TABLE IF NOT EXISTS customers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_code  TEXT    NOT NULL UNIQUE,
  first_name     TEXT    NOT NULL,
  last_name      TEXT    NOT NULL,
  contact_number TEXT,
  address        TEXT,
  credit_limit   REAL    NOT NULL DEFAULT 0,
  status         TEXT    NOT NULL DEFAULT 'active',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);
`;

export const CREATE_CUSTOMER_GROUPS_TABLE = `
CREATE TABLE IF NOT EXISTS customer_groups (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  group_name  TEXT    NOT NULL,
  description TEXT,
  status      TEXT    NOT NULL DEFAULT 'active',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
`;

export const CREATE_CUSTOMER_GROUP_MEMBERS_TABLE = `
CREATE TABLE IF NOT EXISTS customer_group_members (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id    INTEGER NOT NULL,
  customer_id INTEGER NOT NULL,
  joined_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (group_id) REFERENCES customer_groups (id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
  UNIQUE (group_id, customer_id)
);
`;

/* ------------------------------------------------------------------ *
 * Products & Stocks module
 * ------------------------------------------------------------------ */

export const CREATE_CATEGORIES_TABLE = `
CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category_name TEXT  NOT NULL UNIQUE,
  description TEXT,
  status      TEXT    NOT NULL DEFAULT 'active',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
`;

export const CREATE_PRODUCTS_TABLE = `
CREATE TABLE IF NOT EXISTS products (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id   INTEGER,
  product_name  TEXT    NOT NULL,
  barcode       TEXT,
  description   TEXT,
  image_uri     TEXT,
  cost_price    REAL    NOT NULL DEFAULT 0,
  selling_price REAL    NOT NULL DEFAULT 0,
  unit          TEXT    NOT NULL DEFAULT 'pc',
  status        TEXT    NOT NULL DEFAULT 'active',
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL
);
`;

export const CREATE_INVENTORY_TABLE = `
CREATE TABLE IF NOT EXISTS inventory (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id    INTEGER NOT NULL UNIQUE,
  quantity      REAL    NOT NULL DEFAULT 0,
  reorder_level REAL    NOT NULL DEFAULT 0,
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
);
`;

export const CREATE_INVENTORY_MOVEMENTS_TABLE = `
CREATE TABLE IF NOT EXISTS inventory_movements (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id     INTEGER NOT NULL,
  movement_type  TEXT    NOT NULL CHECK (movement_type IN ('IN', 'OUT', 'ADJUSTMENT')),
  quantity       REAL    NOT NULL,
  reference_type TEXT,
  reference_id   INTEGER,
  remarks        TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
);
`;

export const CREATE_SUPPLIERS_TABLE = `
CREATE TABLE IF NOT EXISTS suppliers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_name  TEXT    NOT NULL,
  contact_number TEXT,
  address        TEXT,
  email          TEXT,
  status         TEXT    NOT NULL DEFAULT 'active',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);
`;

export const CREATE_PURCHASE_ORDERS_TABLE = `
CREATE TABLE IF NOT EXISTS purchase_orders (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id  INTEGER,
  order_number TEXT    NOT NULL UNIQUE,
  order_date   TEXT    NOT NULL DEFAULT (datetime('now')),
  status       TEXT    NOT NULL DEFAULT 'pending',
  total_amount REAL    NOT NULL DEFAULT 0,
  remarks      TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE SET NULL
);
`;

export const CREATE_PURCHASE_ORDER_ITEMS_TABLE = `
CREATE TABLE IF NOT EXISTS purchase_order_items (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_order_id INTEGER NOT NULL,
  product_id        INTEGER NOT NULL,
  quantity          REAL    NOT NULL,
  cost_price        REAL    NOT NULL DEFAULT 0,
  subtotal          REAL    NOT NULL DEFAULT 0,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
);
`;

/* ------------------------------------------------------------------ *
 * Buy & Sell transactions module
 * ------------------------------------------------------------------ */

export const CREATE_SALES_TABLE = `
CREATE TABLE IF NOT EXISTS sales (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_number TEXT    NOT NULL UNIQUE,
  transaction_date   TEXT    NOT NULL DEFAULT (datetime('now')),
  sale_type          TEXT    NOT NULL DEFAULT 'CASH' CHECK (sale_type IN ('CASH', 'CREDIT')),
  payment_status     TEXT    NOT NULL DEFAULT 'PAID' CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID')),
  subtotal           REAL    NOT NULL DEFAULT 0,
  discount           REAL    NOT NULL DEFAULT 0,
  total_amount       REAL    NOT NULL DEFAULT 0,
  created_by         INTEGER,
  remarks            TEXT,
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
);
`;

export const CREATE_SALE_ITEMS_TABLE = `
CREATE TABLE IF NOT EXISTS sale_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id      INTEGER NOT NULL,
  product_id   INTEGER,
  product_name TEXT    NOT NULL,
  quantity     REAL    NOT NULL,
  unit_price   REAL    NOT NULL DEFAULT 0,
  subtotal     REAL    NOT NULL DEFAULT 0,
  FOREIGN KEY (sale_id) REFERENCES sales (id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
);
`;

/* ------------------------------------------------------------------ *
 * Utang (debts / credit) module
 *
 * utang_mode:
 *   INDIVIDUAL - one customer is responsible for the entire amount
 *   SHARED     - two customers split the total (e.g. 50/50)
 *   COMMON     - a group shares the purchase, but one payer is liable
 *
 * amount_paid / remaining_balance are kept in sync on every payment.
 * status: UNPAID -> PARTIAL -> PAID (derived from remaining_balance).
 * ------------------------------------------------------------------ */

export const CREATE_UTANGS_TABLE = `
CREATE TABLE IF NOT EXISTS utangs (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_number  TEXT    NOT NULL UNIQUE,
  utang_mode        TEXT    NOT NULL CHECK (utang_mode IN ('INDIVIDUAL', 'SHARED', 'COMMON')),
  customer_id       INTEGER,
  group_id          INTEGER,
  payer_id          INTEGER,
  description       TEXT,
  total_amount      REAL    NOT NULL DEFAULT 0,
  amount_paid       REAL    NOT NULL DEFAULT 0,
  remaining_balance REAL    NOT NULL DEFAULT 0,
  status            TEXT    NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PARTIAL', 'PAID')),
  due_date          TEXT,
  created_by        INTEGER,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  FOREIGN KEY (group_id) REFERENCES customer_groups (id) ON DELETE SET NULL,
  FOREIGN KEY (payer_id) REFERENCES customers (id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
);
`;

export const CREATE_UTANG_PARTICIPANTS_TABLE = `
CREATE TABLE IF NOT EXISTS utang_participants (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  utang_id    INTEGER NOT NULL,
  customer_id INTEGER NOT NULL,
  share_amount REAL   NOT NULL DEFAULT 0,
  is_payer    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (utang_id) REFERENCES utangs (id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE
);
`;

export const CREATE_UTANG_PAYMENTS_TABLE = `
CREATE TABLE IF NOT EXISTS utang_payments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  utang_id    INTEGER NOT NULL,
  amount      REAL    NOT NULL,
  payment_date TEXT   NOT NULL DEFAULT (datetime('now')),
  remarks     TEXT,
  recorded_by INTEGER,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (utang_id) REFERENCES utangs (id) ON DELETE CASCADE,
  FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
);
`;

const SCHEMA_STATEMENTS = [
  CREATE_USERS_TABLE,
  CREATE_CUSTOMERS_TABLE,
  CREATE_CUSTOMER_GROUPS_TABLE,
  CREATE_CUSTOMER_GROUP_MEMBERS_TABLE,
  CREATE_CATEGORIES_TABLE,
  CREATE_PRODUCTS_TABLE,
  CREATE_INVENTORY_TABLE,
  CREATE_INVENTORY_MOVEMENTS_TABLE,
  CREATE_SUPPLIERS_TABLE,
  CREATE_PURCHASE_ORDERS_TABLE,
  CREATE_PURCHASE_ORDER_ITEMS_TABLE,
  CREATE_SALES_TABLE,
  CREATE_SALE_ITEMS_TABLE,
  CREATE_UTANGS_TABLE,
  CREATE_UTANG_PARTICIPANTS_TABLE,
  CREATE_UTANG_PAYMENTS_TABLE,
];

let dbInstance: SQLiteDatabase | null = null;
let initPromise: Promise<SQLiteDatabase> | null = null;

/**
 * Returns the shared database connection, creating it if needed.
 * Prefer this over calling `openDatabaseAsync` directly so the schema
 * is guaranteed to exist.
 */
export async function getDatabase(): Promise<SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = initializeDatabase();
  }
  dbInstance = await initPromise;
  return dbInstance;
}

/**
 * Opens the database and ensures every table exists.
 * Safe to call multiple times; the work is memoized.
 */
export async function initializeDatabase(): Promise<SQLiteDatabase> {
  const db = await openDatabase();

  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  for (const statement of SCHEMA_STATEMENTS) {
    await db.execAsync(statement);
  }

  // Lightweight migrations for columns added after the first release.
  // `CREATE TABLE IF NOT EXISTS` won't alter existing tables, so new
  // columns are added here guarded by a column check.
  await ensureColumn(db, 'products', 'image_uri', 'TEXT');

  // PRAGMA statements do not support bind parameters, so the (trusted,
  // numeric) version constant is inlined directly.
  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);

  dbInstance = db;
  return db;
}

/**
 * Adds a column to a table if it does not already exist.
 * `definition` is a trusted SQL fragment (e.g. "TEXT").
 */
async function ensureColumn(
  db: SQLiteDatabase,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const rows = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`
  );
  const exists = rows.some((row) => row.name === column);
  if (!exists) {
    await db.execAsync(
      `ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`
    );
  }
}

/**
 * Closes the cached connection. Mainly useful for tests or resets.
 */
export async function closeDatabase(): Promise<void> {
  if (dbInstance) {
    await dbInstance.closeAsync();
    dbInstance = null;
    initPromise = null;
  }
}

export { dbConfig };