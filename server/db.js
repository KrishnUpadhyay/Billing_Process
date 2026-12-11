import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getAppBaseDir() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return process.env.MAAMELDI_BASE_DIR || path.join(localAppData, 'MaaMeldiBilling');
}

export function getDbPath() {
  const dataDir = path.join(getAppBaseDir(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, 'billing.db');
}

export function getDefaultBackupDir() {
  const backupDir = path.join(getAppBaseDir(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  return backupDir;
}

export function openDatabase(customPath) {
  const dbPath = customPath || getDbPath();
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  initSchema(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS app_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      name_gu TEXT NOT NULL DEFAULT 'માઁ મેલડી ગૃહ ઉદ્યોગ',
      name_en TEXT NOT NULL DEFAULT 'Maa Meldi Gruh Udyog',
      category TEXT NOT NULL DEFAULT 'Papad & Snacks, Wholesale and Retail',
      logo_url TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
      preferred_language TEXT NOT NULL DEFAULT 'gu' CHECK (preferred_language IN ('gu', 'en')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS business_settings (
      business_id TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE RESTRICT,
      address TEXT NOT NULL DEFAULT '',
      mobile_1 TEXT NOT NULL DEFAULT '',
      mobile_2 TEXT NOT NULL DEFAULT '',
      gst_number TEXT NOT NULL DEFAULT '',
      invoice_prefix TEXT NOT NULL DEFAULT 'MMG',
      financial_year TEXT NOT NULL DEFAULT '2026-27',
      next_invoice_number INTEGER NOT NULL DEFAULT 1 CHECK (next_invoice_number >= 1),
      default_language TEXT NOT NULL DEFAULT 'gu' CHECK (default_language IN ('gu', 'en')),
      default_invoice_language TEXT NOT NULL DEFAULT 'gu' CHECK (default_invoice_language IN ('gu', 'en')),
      default_invoice_style TEXT NOT NULL DEFAULT 'traditional' CHECK (default_invoice_style IN ('traditional', 'modern')),
      printer_paper_size TEXT NOT NULL DEFAULT 'A4' CHECK (printer_paper_size IN ('A4', 'A5', '58mm', '80mm')),
      tax_enabled INTEGER NOT NULL DEFAULT 0,
      default_tax_rate REAL NOT NULL DEFAULT 0,
      terms_gu TEXT NOT NULL DEFAULT '• વેચેલો માલ પાછો લેવામાં આવશે નહીં.
• બિલની રકમ સમયસર ચૂકવવી.',
      terms_en TEXT NOT NULL DEFAULT '• Goods once sold will not be taken back.
• Please pay the bill amount on time.',
      backup_dir TEXT NOT NULL DEFAULT '',
      dark_mode INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS product_categories (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      name_gu TEXT NOT NULL,
      name_en TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      category_id TEXT REFERENCES product_categories(id) ON DELETE SET NULL,
      name_gu TEXT NOT NULL,
      name_en TEXT NOT NULL,
      sku TEXT NOT NULL,
      barcode TEXT,
      image_url TEXT,
      purchase_price REAL NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
      retail_price REAL NOT NULL DEFAULT 0 CHECK (retail_price >= 0),
      wholesale_price REAL NOT NULL DEFAULT 0 CHECK (wholesale_price >= 0),
      stock_unit TEXT NOT NULL DEFAULT 'kg' CHECK (stock_unit IN ('box', 'kg', 'gram', 'packet', 'piece')),
      kg_per_box REAL NOT NULL DEFAULT 1 CHECK (kg_per_box > 0),
      low_stock_alert REAL NOT NULL DEFAULT 5 CHECK (low_stock_alert >= 0),
      needs_verification INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (business_id, sku)
    );

    CREATE TABLE IF NOT EXISTS inventory (
      product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE RESTRICT,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      available_qty REAL NOT NULL DEFAULT 0 CHECK (available_qty >= 0),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'sale', 'adjustment_in', 'adjustment_out', 'sale_reversal')),
      qty_delta REAL NOT NULL,
      unit TEXT NOT NULL,
      qty_in_base_unit REAL NOT NULL,
      balance_after REAL NOT NULL CHECK (balance_after >= 0),
      reference_type TEXT,
      reference_id TEXT,
      reason TEXT NOT NULL DEFAULT '',
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      mobile TEXT DEFAULT '',
      address TEXT DEFAULT '',
      customer_type TEXT NOT NULL DEFAULT 'retail' CHECK (customer_type IN ('retail', 'wholesale')),
      gst_number TEXT DEFAULT '',
      outstanding_balance REAL NOT NULL DEFAULT 0,
      total_purchases REAL NOT NULL DEFAULT 0,
      is_walk_in INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      bill_number TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      customer_id TEXT REFERENCES customers(id) ON DELETE RESTRICT,
      customer_name_snapshot TEXT NOT NULL,
      customer_mobile_snapshot TEXT DEFAULT '',
      customer_address_snapshot TEXT DEFAULT '',
      price_tier TEXT NOT NULL DEFAULT 'retail' CHECK (price_tier IN ('retail', 'wholesale')),
      subtotal REAL NOT NULL CHECK (subtotal >= 0),
      discount_amount REAL NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
      tax_amount REAL NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
      grand_total REAL NOT NULL CHECK (grand_total >= 0),
      paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
      due_amount REAL NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'credit', 'mixed')),
      payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
      status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
      invoice_language TEXT NOT NULL DEFAULT 'gu' CHECK (invoice_language IN ('gu', 'en')),
      notes TEXT DEFAULT '',
      cancelled_reason TEXT,
      cancelled_at TEXT,
      cancelled_by TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (business_id, bill_number)
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      product_name_gu_snapshot TEXT NOT NULL,
      product_name_en_snapshot TEXT NOT NULL,
      unit TEXT NOT NULL CHECK (unit IN ('box', 'kg', 'gram', 'packet', 'piece')),
      quantity REAL NOT NULL CHECK (quantity > 0),
      box_count REAL NOT NULL DEFAULT 0,
      kg_weight REAL NOT NULL DEFAULT 0,
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      discount_amount REAL NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
      line_total REAL NOT NULL CHECK (line_total >= 0),
      base_qty_deducted REAL NOT NULL CHECK (base_qty_deducted >= 0)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      customer_id TEXT REFERENCES customers(id) ON DELETE RESTRICT,
      invoice_id TEXT REFERENCES invoices(id) ON DELETE RESTRICT,
      idempotency_key TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer')),
      reference_note TEXT DEFAULT '',
      is_verified INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS customer_ledger (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      entry_type TEXT NOT NULL CHECK (entry_type IN ('invoice_debit', 'payment_credit', 'invoice_reversal')),
      reference_id TEXT,
      debit REAL NOT NULL DEFAULT 0 CHECK (debit >= 0),
      credit REAL NOT NULL DEFAULT 0 CHECK (credit >= 0),
      balance_after REAL NOT NULL,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      supplier_name TEXT NOT NULL,
      supplier_bill_no TEXT DEFAULT '',
      purchase_date TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      total_amount REAL NOT NULL CHECK (total_amount >= 0),
      notes TEXT DEFAULT '',
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_items (
      id TEXT PRIMARY KEY,
      purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE RESTRICT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      quantity REAL NOT NULL CHECK (quantity > 0),
      unit TEXT NOT NULL,
      unit_cost REAL NOT NULL CHECK (unit_cost >= 0),
      line_total REAL NOT NULL CHECK (line_total >= 0)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      actor_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      old_data TEXT,
      new_data TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS backup_history (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
      export_type TEXT NOT NULL CHECK (export_type IN ('sqlite_auto', 'sqlite_manual', 'json', 'csv')),
      file_path TEXT DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 1,
      record_counts TEXT NOT NULL DEFAULT '{}',
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_business ON products(business_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_invoices_business_date ON invoices(business_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(business_id, product_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_customer_ledger_cust ON customer_ledger(customer_id, created_at DESC);
  `);

  const hasMig = db.prepare('SELECT 1 FROM schema_migrations WHERE version = 1').get();
  if (!hasMig) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (1)').run();
  }

  const hasSecret = db.prepare("SELECT value FROM app_secrets WHERE key = 'token_secret'").get();
  if (!hasSecret) {
    db.prepare("INSERT INTO app_secrets (key, value) VALUES ('token_secret', ?)").run(
      crypto.randomBytes(32).toString('hex')
    );
  }
}
