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
 *  - utang_participants     Legacy group participants and designated payer
 *  - utang_payments         Partial payment log for an utang
 *  - debt_accounts          Outstanding balance account per responsible customer
 *  - debt_obligations       Itemized credit purchases under an account
 *  - debt_payments          Customer receipts allocated to debt obligations
 *  - payment_allocations    Product-level application of each payment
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
  gender         TEXT CHECK (gender IN ('male', 'female') OR gender IS NULL),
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
  customer_id        INTEGER,
  sale_type          TEXT    NOT NULL DEFAULT 'CASH' CHECK (sale_type IN ('CASH', 'CREDIT')),
  payment_status     TEXT    NOT NULL DEFAULT 'PAID' CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID')),
  subtotal           REAL    NOT NULL DEFAULT 0,
  discount           REAL    NOT NULL DEFAULT 0,
  total_amount       REAL    NOT NULL DEFAULT 0,
  created_by         INTEGER,
  remarks            TEXT,
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL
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
  unit_cost_centavos INTEGER,
  FOREIGN KEY (sale_id) REFERENCES sales (id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
);
`;

export const CREATE_EXPENSES_TABLE = `
CREATE TABLE IF NOT EXISTS expenses (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  expense_date    TEXT    NOT NULL,
  category        TEXT    NOT NULL,
  amount_centavos INTEGER NOT NULL CHECK (amount_centavos > 0),
  note            TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
`;

const CREATE_EXPENSE_DATE_INDEX = `
CREATE INDEX IF NOT EXISTS idx_expenses_expense_date
  ON expenses (expense_date);
`;

/* ------------------------------------------------------------------ *
 * Utang (debts / credit) module
 *
 * utang_mode:
 *   INDIVIDUAL - one customer is responsible for the entire amount
 *   SHARED     - two customers split the total (e.g. 50/50)
 *   COMMON     - a group purchase with one responsible payer; participants
 *                are not automatically liable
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

export const CREATE_DEBT_ACCOUNTS_TABLE = `
CREATE TABLE IF NOT EXISTS debt_accounts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL UNIQUE,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT
);
`;

export const CREATE_DEBT_OBLIGATIONS_TABLE = `
CREATE TABLE IF NOT EXISTS debt_obligations (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  debt_account_id  INTEGER NOT NULL,
  legacy_utang_id  INTEGER UNIQUE,
  reference_number TEXT    NOT NULL UNIQUE,
  debt_type        TEXT    NOT NULL CHECK (debt_type IN ('INDIVIDUAL', 'SHARED', 'COMMON')),
  group_id         INTEGER,
  description      TEXT,
  source_reference TEXT,
  obligation_kind  TEXT    NOT NULL DEFAULT 'PURCHASE'
                          CHECK (obligation_kind IN ('PURCHASE', 'OPENING_BALANCE')),
  obligation_date  TEXT    NOT NULL DEFAULT (datetime('now')),
  due_date         TEXT,
  total_centavos   INTEGER NOT NULL CHECK (total_centavos >= 0),
  created_by       INTEGER,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (debt_account_id) REFERENCES debt_accounts (id) ON DELETE RESTRICT,
  FOREIGN KEY (legacy_utang_id) REFERENCES utangs (id) ON DELETE SET NULL,
  FOREIGN KEY (group_id) REFERENCES customer_groups (id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
);
`;

export const CREATE_DEBT_OBLIGATION_ITEMS_TABLE = `
CREATE TABLE IF NOT EXISTS debt_obligation_items (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  obligation_id       INTEGER NOT NULL,
  product_id          INTEGER,
  product_name        TEXT    NOT NULL,
  quantity            REAL    NOT NULL CHECK (quantity > 0),
  unit_price_centavos INTEGER NOT NULL CHECK (unit_price_centavos >= 0),
  line_total_centavos INTEGER NOT NULL CHECK (line_total_centavos >= 0),
  created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (obligation_id) REFERENCES debt_obligations (id) ON DELETE RESTRICT,
  FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
);
`;

export const CREATE_DEBT_GROUP_MEMBERS_TABLE = `
CREATE TABLE IF NOT EXISTS debt_group_members (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  obligation_id  INTEGER NOT NULL,
  customer_id    INTEGER,
  customer_name  TEXT    NOT NULL,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (obligation_id) REFERENCES debt_obligations (id) ON DELETE RESTRICT,
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
  UNIQUE (obligation_id, customer_id)
);
`;

export const CREATE_DEBT_PAYMENTS_TABLE = `
CREATE TABLE IF NOT EXISTS debt_payments (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  debt_account_id   INTEGER NOT NULL,
  amount_centavos   INTEGER NOT NULL CHECK (amount_centavos > 0),
  payment_date      TEXT    NOT NULL DEFAULT (datetime('now')),
  external_reference TEXT,
  remarks           TEXT,
  recorded_by       INTEGER,
  legacy_payment_id INTEGER UNIQUE,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (debt_account_id) REFERENCES debt_accounts (id) ON DELETE RESTRICT,
  FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL
);
`;

export const CREATE_PAYMENT_ALLOCATIONS_TABLE = `
CREATE TABLE IF NOT EXISTS payment_allocations (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id          INTEGER NOT NULL,
  obligation_id       INTEGER NOT NULL,
  obligation_item_id  INTEGER NOT NULL,
  amount_centavos     INTEGER NOT NULL CHECK (amount_centavos > 0),
  created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (payment_id) REFERENCES debt_payments (id) ON DELETE RESTRICT,
  FOREIGN KEY (obligation_id) REFERENCES debt_obligations (id) ON DELETE RESTRICT,
  FOREIGN KEY (obligation_item_id) REFERENCES debt_obligation_items (id) ON DELETE RESTRICT,
  UNIQUE (payment_id, obligation_item_id)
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
  CREATE_EXPENSES_TABLE,
  CREATE_EXPENSE_DATE_INDEX,
  CREATE_UTANGS_TABLE,
  CREATE_UTANG_PARTICIPANTS_TABLE,
  CREATE_UTANG_PAYMENTS_TABLE,
  CREATE_DEBT_ACCOUNTS_TABLE,
  CREATE_DEBT_OBLIGATIONS_TABLE,
  CREATE_DEBT_OBLIGATION_ITEMS_TABLE,
  CREATE_DEBT_GROUP_MEMBERS_TABLE,
  CREATE_DEBT_PAYMENTS_TABLE,
  CREATE_PAYMENT_ALLOCATIONS_TABLE,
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

  await migrateLegacyUtangs(db);

  // Lightweight migrations for columns added after the first release.
  // `CREATE TABLE IF NOT EXISTS` won't alter existing tables, so new
  // columns are added here guarded by a column check.
  await ensureColumn(
    db,
    'customers',
    'gender',
    "TEXT CHECK (gender IN ('male', 'female') OR gender IS NULL)"
  );
  await ensureColumn(db, 'products', 'image_uri', 'TEXT');
  await ensureColumn(db, 'sale_items', 'unit_cost_centavos', 'INTEGER');
  await ensureColumn(
    db,
    'sales',
    'customer_id',
    'INTEGER REFERENCES customers (id) ON DELETE SET NULL'
  );
  await ensureColumn(db, 'debt_obligations', 'source_reference', 'TEXT');
  await ensureColumn(
    db,
    'debt_obligations',
    'obligation_kind',
    "TEXT NOT NULL DEFAULT 'PURCHASE' CHECK (obligation_kind IN ('PURCHASE', 'OPENING_BALANCE'))"
  );
  await ensureColumn(db, 'debt_payments', 'external_reference', 'TEXT');
  await db.execAsync(`
    UPDATE debt_obligations
       SET obligation_kind = 'OPENING_BALANCE'
     WHERE legacy_utang_id IS NULL
       AND (SELECT COUNT(*) FROM debt_obligation_items i
             WHERE i.obligation_id = debt_obligations.id) = 1
       AND EXISTS (
         SELECT 1 FROM debt_obligation_items i
          WHERE i.obligation_id = debt_obligations.id
            AND i.product_id IS NULL
       );
  `);

  // PRAGMA statements do not support bind parameters, so the (trusted,
  // numeric) version constant is inlined directly.
  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);

  dbInstance = db;
  return db;
}

async function migrateLegacyUtangs(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      INSERT OR IGNORE INTO debt_accounts (customer_id)
      SELECT DISTINCT COALESCE(u.payer_id, u.customer_id, p.customer_id)
        FROM utangs u
        LEFT JOIN utang_participants p
          ON p.utang_id = u.id AND p.is_payer = 1
       WHERE COALESCE(u.payer_id, u.customer_id, p.customer_id) IS NOT NULL;
    `);

    await db.execAsync(`
      INSERT OR IGNORE INTO debt_obligations
        (debt_account_id, legacy_utang_id, reference_number, debt_type,
         group_id, description, obligation_date, due_date, total_centavos, created_by)
      SELECT a.id, u.id, u.reference_number, u.utang_mode, u.group_id,
             u.description, u.created_at, u.due_date,
             CAST(ROUND(u.total_amount * 100) AS INTEGER), u.created_by
        FROM utangs u
        JOIN debt_accounts a
          ON a.customer_id = COALESCE(
            u.payer_id,
            u.customer_id,
            (SELECT p.customer_id FROM utang_participants p
              WHERE p.utang_id = u.id AND p.is_payer = 1 LIMIT 1)
          )
       WHERE NOT EXISTS (
         SELECT 1 FROM debt_obligations d WHERE d.legacy_utang_id = u.id
       );
    `);

    await db.execAsync(`
      INSERT INTO debt_obligation_items
        (obligation_id, product_id, product_name, quantity,
         unit_price_centavos, line_total_centavos)
      SELECT d.id, NULL,
             COALESCE(NULLIF(TRIM(u.description), ''), u.reference_number),
             1, d.total_centavos, d.total_centavos
        FROM debt_obligations d
        JOIN utangs u ON u.id = d.legacy_utang_id
       WHERE NOT EXISTS (
         SELECT 1 FROM debt_obligation_items i WHERE i.obligation_id = d.id
       );
    `);

    await db.execAsync(`
      INSERT OR IGNORE INTO debt_group_members
        (obligation_id, customer_id, customer_name)
      SELECT d.id, p.customer_id,
             COALESCE(NULLIF(TRIM(c.first_name || ' ' || c.last_name), ''), 'Customer')
        FROM utang_participants p
        JOIN debt_obligations d ON d.legacy_utang_id = p.utang_id
        JOIN customers c ON c.id = p.customer_id;
    `);

    await db.execAsync(`
      INSERT OR IGNORE INTO debt_payments
        (debt_account_id, amount_centavos, payment_date, remarks,
         recorded_by, legacy_payment_id)
      SELECT d.debt_account_id, CAST(ROUND(p.amount * 100) AS INTEGER),
             p.payment_date, p.remarks, p.recorded_by, p.id
        FROM utang_payments p
        JOIN debt_obligations d ON d.legacy_utang_id = p.utang_id
       WHERE p.amount > 0;
    `);

    await db.execAsync(`
      INSERT OR IGNORE INTO payment_allocations
        (payment_id, obligation_id, obligation_item_id, amount_centavos)
      SELECT dp.id, d.id, i.id, dp.amount_centavos
        FROM debt_payments dp
        JOIN utang_payments old_payment ON old_payment.id = dp.legacy_payment_id
        JOIN debt_obligations d ON d.legacy_utang_id = old_payment.utang_id
        JOIN debt_obligation_items i ON i.obligation_id = d.id
       WHERE i.id = (
         SELECT MIN(first_item.id) FROM debt_obligation_items first_item
          WHERE first_item.obligation_id = d.id
       );
    `);
  });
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