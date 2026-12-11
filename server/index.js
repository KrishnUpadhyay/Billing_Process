import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDbPath, getDefaultBackupDir, openDatabase } from './db.js';
import { getTokenSecret, hashPassword, requireAdmin, requireAuth, signToken, verifyPassword } from './auth.js';
import { createVerifiedBackup, startDailyBackupScheduler, verifySqliteIntegrity } from './backup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

export function getLanUrls(port) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

const SEED_PRODUCTS = [
  ['મકાઈ પૌઆ', 'Makai Paua (Corn Flakes)', 'MMG-001', 'snacks', 'kg', 10],
  ['ચીઝ બોલ', 'Cheese Ball', 'MMG-002', 'snacks', 'kg', 5],
  ['મકાઈ વેફર્સ', 'Makai Wafers (Corn Wafers)', 'MMG-003', 'snacks', 'kg', 10],
  ['મકાઈ પાપડ', 'Makai Papad (Corn Papad)', 'MMG-004', 'papad', 'kg', 10],
  ['જાર (જુવાર) પાપડ', 'Jowar Papad', 'MMG-005', 'papad', 'kg', 10],
  ['ચોખાના પાપડ', 'Chokha Papad (Rice Papad)', 'MMG-006', 'papad', 'kg', 10],
  ['રાગીના પાપડ', 'Ragi Papad', 'MMG-007', 'papad', 'kg', 10],
  ['ચકરી', 'Chakri', 'MMG-008', 'snacks', 'kg', 10],
  ['બટાકા વેફર્સ', 'Bataka Wafers (Potato Wafers)', 'MMG-009', 'snacks', 'kg', 10],
  ['અડદના પાપડ', 'Adad Papad (Urad Papad)', 'MMG-010', 'papad', 'kg', 10],
  ['બટાકાની છીણ', 'Bataka Chhin (Potato Chivda/Shreds)', 'MMG-011', 'snacks', 'kg', 10]
];

export function createServer({ dbPath, port = Number(process.env.PORT || 47821) } = {}) {
  const db = openDatabase(dbPath);
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  const auth = requireAuth(db);

  // Public status
  app.get('/api/status', (_req, res) => {
    const biz = db.prepare('SELECT id, name_gu, name_en FROM businesses LIMIT 1').get();
    const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
    res.json({
      initialized: Boolean(biz && userCount > 0),
      businessNameGu: biz?.name_gu || 'માઁ મેલડી ગૃહ ઉદ્યોગ',
      businessNameEn: biz?.name_en || 'Maa Meldi Gruh Udyog',
      port
    });
  });

  // First-time bootstrap
  app.post('/api/bootstrap', (req, res) => {
    const existing = db.prepare('SELECT id FROM businesses LIMIT 1').get();
    if (existing) {
      return res.status(400).json({ error: 'Business already initialized. Please sign in.' });
    }

    const {
      username = 'admin',
      password,
      ownerName = 'Owner',
      nameGu = 'માઁ મેલડી ગૃહ ઉદ્યોગ',
      nameEn = 'Maa Meldi Gruh Udyog',
      address = '',
      mobile1 = '',
      mobile2 = '',
      gstNumber = '',
      invoicePrefix = 'MMG',
      financialYear = '2026-27',
      defaultLanguage = 'gu',
      printerPaperSize = 'A4'
    } = req.body;

    if (!password || String(password).length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters' });
    }

    const businessId = crypto.randomUUID();
    const userId = crypto.randomUUID();
    const catPapadId = crypto.randomUUID();
    const catSnacksId = crypto.randomUUID();

    const runBootstrap = db.transaction(() => {
      db.prepare('INSERT INTO businesses (id, name_gu, name_en) VALUES (?, ?, ?)').run(businessId, nameGu, nameEn);

      db.prepare(
        `INSERT INTO users (id, business_id, username, full_name, password_hash, role, preferred_language)
         VALUES (?, ?, ?, ?, ?, 'admin', ?)`
      ).run(userId, businessId, String(username).trim().toLowerCase(), ownerName.trim(), hashPassword(password), defaultLanguage);

      db.prepare(
        `INSERT INTO business_settings (
          business_id, address, mobile_1, mobile_2, gst_number, invoice_prefix,
          financial_year, default_language, default_invoice_language, printer_paper_size, backup_dir
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        businessId,
        address,
        mobile1,
        mobile2,
        gstNumber,
        invoicePrefix,
        financialYear,
        defaultLanguage,
        defaultLanguage,
        printerPaperSize,
        getDefaultBackupDir()
      );

      db.prepare('INSERT INTO product_categories (id, business_id, name_gu, name_en, sort_order) VALUES (?, ?, ?, ?, 1)')
        .run(catPapadId, businessId, 'પાપડ', 'Papad');
      db.prepare('INSERT INTO product_categories (id, business_id, name_gu, name_en, sort_order) VALUES (?, ?, ?, ?, 2)')
        .run(catSnacksId, businessId, 'નાસ્તા અને વેફર્સ', 'Snacks & Wafers');

      const insProd = db.prepare(
        `INSERT INTO products (
          id, business_id, category_id, name_gu, name_en, sku,
          purchase_price, retail_price, wholesale_price, stock_unit, kg_per_box, low_stock_alert
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, 5)`
      );
      const insInv = db.prepare('INSERT INTO inventory (product_id, business_id, available_qty) VALUES (?, ?, 0)');

      for (const [nGu, nEn, sku, catKey, unit, kgBox] of SEED_PRODUCTS) {
        const pid = crypto.randomUUID();
        insProd.run(pid, businessId, catKey === 'papad' ? catPapadId : catSnacksId, nGu, nEn, sku, unit, kgBox);
        insInv.run(pid, businessId);
      }
    });

    runBootstrap();
    const secret = getTokenSecret(db);
    const token = signToken({ userId, businessId, exp: Date.now() + 30 * 24 * 3600 * 1000 }, secret);
    const user = db.prepare('SELECT id, business_id, username, full_name, role, preferred_language FROM users WHERE id = ?').get(userId);
    res.json({ token, user });
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    const user = db
      .prepare('SELECT * FROM users WHERE username = ? AND is_active = 1')
      .get(String(username || '').trim().toLowerCase());

    if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const secret = getTokenSecret(db);
    const token = signToken({ userId: user.id, businessId: user.business_id, exp: Date.now() + 30 * 24 * 3600 * 1000 }, secret);
    res.json({
      token,
      user: {
        id: user.id,
        business_id: user.business_id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
        preferred_language: user.preferred_language
      }
    });
  });

  app.get('/api/auth/me', auth, (req, res) => {
    res.json({ user: req.user });
  });

  // Preferences
  app.post('/api/preferences', auth, (req, res) => {
    const { preferred_language, dark_mode } = req.body;
    if (preferred_language) {
      db.prepare('UPDATE users SET preferred_language = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ?')
        .run(preferred_language, req.user.id);
    }
    if (typeof dark_mode === 'boolean') {
      db.prepare('UPDATE business_settings SET dark_mode = ? WHERE business_id = ?')
        .run(dark_mode ? 1 : 0, req.user.business_id);
    }
    res.json({ ok: true });
  });

  // Full business data load
  app.get('/api/data', auth, (req, res) => {
    const bId = req.user.business_id;
    const business = db.prepare('SELECT * FROM businesses WHERE id = ?').get(bId);
    const settingsRow = db.prepare('SELECT * FROM business_settings WHERE business_id = ?').get(bId);
    const settings = settingsRow
      ? { ...settingsRow, tax_enabled: Boolean(settingsRow.tax_enabled), dark_mode: Boolean(settingsRow.dark_mode) }
      : null;

    const categories = db.prepare('SELECT * FROM product_categories WHERE business_id = ? ORDER BY sort_order').all(bId);
    const products = db
      .prepare(
        `SELECT p.*, COALESCE(i.available_qty, 0) as available_qty
         FROM products p LEFT JOIN inventory i ON i.product_id = p.id
         WHERE p.business_id = ? ORDER BY p.name_en`
      )
      .all(bId)
      .map((p) => ({ ...p, needs_verification: Boolean(p.needs_verification), is_active: Boolean(p.is_active) }));

    const customers = db
      .prepare('SELECT * FROM customers WHERE business_id = ? ORDER BY name')
      .all(bId)
      .map((c) => ({ ...c, is_walk_in: Boolean(c.is_walk_in), is_active: Boolean(c.is_active) }));

    const invRows = db.prepare('SELECT * FROM invoices WHERE business_id = ? ORDER BY created_at DESC LIMIT 1000').all(bId);
    const itemsStmt = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?');
    const invoices = invRows.map((inv) => ({ ...inv, items: itemsStmt.all(inv.id) }));

    const payments = db
      .prepare('SELECT * FROM payments WHERE business_id = ? ORDER BY created_at DESC LIMIT 1000')
      .all(bId)
      .map((p) => ({ ...p, is_verified: Boolean(p.is_verified) }));

    const purRows = db.prepare('SELECT * FROM purchases WHERE business_id = ? ORDER BY created_at DESC LIMIT 500').all(bId);
    const purItemStmt = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?');
    const purchases = purRows.map((p) => ({ ...p, items: purItemStmt.all(p.id) }));

    const stockMovements = db
      .prepare('SELECT * FROM stock_movements WHERE business_id = ? ORDER BY created_at DESC LIMIT 1000')
      .all(bId);
    const customerLedger = db
      .prepare('SELECT * FROM customer_ledger WHERE business_id = ? ORDER BY created_at DESC LIMIT 1000')
      .all(bId);

    const members = req.user.role === 'admin'
      ? db.prepare('SELECT id, business_id, username, full_name, role, preferred_language, is_active, created_at FROM users WHERE business_id = ?').all(bId)
          .map((m) => ({ ...m, is_active: Boolean(m.is_active) }))
      : [];

    const auditLogs = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM audit_logs WHERE business_id = ? ORDER BY created_at DESC LIMIT 300').all(bId)
      : [];

    const backupHistory = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM backup_history WHERE business_id = ? ORDER BY created_at DESC LIMIT 50').all(bId)
          .map((b) => ({ ...b, verified: Boolean(b.verified), record_counts: JSON.parse(b.record_counts || '{}') }))
      : [];

    res.json({
      business,
      settings,
      members,
      categories,
      products,
      customers,
      invoices,
      payments,
      purchases,
      stockMovements,
      customerLedger,
      auditLogs,
      backupHistory,
      networkInfo: {
        port,
        lanUrls: getLanUrls(port),
        dbPath: getDbPath(),
        defaultBackupDir: getDefaultBackupDir()
      }
    });
  });

  // Products (Admin)
  app.post('/api/products', auth, requireAdmin, (req, res) => {
    const bId = req.user.business_id;
    const id = crypto.randomUUID();
    const p = req.body;
    const run = db.transaction(() => {
      db.prepare(
        `INSERT INTO products (
          id, business_id, category_id, name_gu, name_en, sku, barcode,
          purchase_price, retail_price, wholesale_price, stock_unit, kg_per_box, low_stock_alert, needs_verification
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id, bId, p.category_id || null, p.name_gu, p.name_en, p.sku, p.barcode || null,
        p.purchase_price || 0, p.retail_price || 0, p.wholesale_price || 0,
        p.stock_unit || 'kg', p.kg_per_box || 1, p.low_stock_alert || 5, p.needs_verification ? 1 : 0
      );
      db.prepare('INSERT INTO inventory (product_id, business_id, available_qty) VALUES (?, ?, 0)').run(id, bId);
    });
    run();
    res.json({ id });
  });

  app.put('/api/products/:id', auth, requireAdmin, (req, res) => {
    const p = req.body;
    db.prepare(
      `UPDATE products SET category_id = ?, name_gu = ?, name_en = ?, sku = ?, barcode = ?,
       purchase_price = ?, retail_price = ?, wholesale_price = ?, stock_unit = ?,
       kg_per_box = ?, low_stock_alert = ?, needs_verification = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND business_id = ?`
    ).run(
      p.category_id || null, p.name_gu, p.name_en, p.sku, p.barcode || null,
      p.purchase_price || 0, p.retail_price || 0, p.wholesale_price || 0,
      p.stock_unit || 'kg', p.kg_per_box || 1, p.low_stock_alert || 5, p.needs_verification ? 1 : 0,
      req.params.id, req.user.business_id
    );
    res.json({ ok: true });
  });

  app.patch('/api/products/:id/archive', auth, requireAdmin, (req, res) => {
    db.prepare('UPDATE products SET is_active = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ? AND business_id = ?')
      .run(req.body.is_active ? 1 : 0, req.params.id, req.user.business_id);
    res.json({ ok: true });
  });

  // Stock adjustment (Admin, atomic)
  app.post('/api/stock/adjust', auth, requireAdmin, (req, res) => {
    const { product_id, qty_delta, unit, reason } = req.body;
    const bId = req.user.business_id;
    const run = db.transaction(() => {
      const inv = db.prepare('SELECT available_qty FROM inventory WHERE product_id = ? AND business_id = ?').get(product_id, bId);
      if (!inv) throw new Error('Inventory record not found');
      const next = inv.available_qty + Number(qty_delta);
      if (next < 0) throw new Error('Negative stock not allowed');
      db.prepare('UPDATE inventory SET available_qty = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE product_id = ?')
        .run(next, product_id);
      db.prepare(
        `INSERT INTO stock_movements (id, business_id, product_id, movement_type, qty_delta, unit, qty_in_base_unit, balance_after, reference_type, reason, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual_adjustment', ?, ?)`
      ).run(crypto.randomUUID(), bId, product_id, qty_delta >= 0 ? 'adjustment_in' : 'adjustment_out', qty_delta, unit, qty_delta, next, reason || '', req.user.id);
      db.prepare('INSERT INTO audit_logs (id, business_id, actor_id, action, entity_type, entity_id, old_data, new_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(crypto.randomUUID(), bId, req.user.id, 'stock_adjusted', 'product', product_id, JSON.stringify({ qty: inv.available_qty }), JSON.stringify({ qty: next, reason }));
      return next;
    });
    try {
      const nextQty = run();
      res.json({ available_qty: nextQty });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Purchases (Admin, atomic)
  app.post('/api/purchases', auth, requireAdmin, (req, res) => {
    const bId = req.user.business_id;
    const { supplier_name, supplier_bill_no, total_amount, notes, items } = req.body;
    const purchaseId = crypto.randomUUID();
    const run = db.transaction(() => {
      db.prepare(
        `INSERT INTO purchases (id, business_id, supplier_name, supplier_bill_no, total_amount, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(purchaseId, bId, supplier_name, supplier_bill_no || '', total_amount, notes || '', req.user.id);

      for (const it of items) {
        db.prepare(
          `INSERT INTO purchase_items (id, purchase_id, product_id, quantity, unit, unit_cost, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), purchaseId, it.product_id, it.quantity, it.unit, it.unit_cost, it.line_total);

        db.prepare('UPDATE inventory SET available_qty = available_qty + ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE product_id = ? AND business_id = ?')
          .run(it.base_qty_added, it.product_id, bId);
        const inv = db.prepare('SELECT available_qty FROM inventory WHERE product_id = ?').get(it.product_id);

        db.prepare(
          `INSERT INTO stock_movements (id, business_id, product_id, movement_type, qty_delta, unit, qty_in_base_unit, balance_after, reference_type, reference_id, reason, created_by)
           VALUES (?, ?, ?, 'purchase', ?, ?, ?, ?, 'purchase', ?, ?, ?)`
        ).run(crypto.randomUUID(), bId, it.product_id, it.base_qty_added, it.unit, it.base_qty_added, inv.available_qty, purchaseId, `Purchase from ${supplier_name}`, req.user.id);
      }
    });
    run();
    res.json({ id: purchaseId });
  });

  // Customers
  app.post('/api/customers', auth, (req, res) => {
    const bId = req.user.business_id;
    const c = req.body;
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO customers (id, business_id, name, mobile, address, customer_type, gst_number)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, bId, c.name, c.mobile || '', c.address || '', c.customer_type || 'retail', c.gst_number || '');
    const created = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    res.json({ ...created, is_walk_in: Boolean(created.is_walk_in), is_active: Boolean(created.is_active) });
  });

  app.put('/api/customers/:id', auth, (req, res) => {
    const c = req.body;
    db.prepare(
      `UPDATE customers SET name = ?, mobile = ?, address = ?, customer_type = ?, gst_number = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? AND business_id = ?`
    ).run(c.name, c.mobile || '', c.address || '', c.customer_type || 'retail', c.gst_number || '', req.params.id, req.user.business_id);
    res.json({ ok: true });
  });

  app.patch('/api/customers/:id/archive', auth, (req, res) => {
    db.prepare('UPDATE customers SET is_active = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ? AND business_id = ?')
      .run(req.body.is_active ? 1 : 0, req.params.id, req.user.business_id);
    res.json({ ok: true });
  });

  // Atomic Invoice Creation
  app.post('/api/invoices', auth, (req, res) => {
    const bId = req.user.business_id;
    const p = req.body;
    const run = db.transaction(() => {
      const existing = db.prepare('SELECT id, bill_number FROM invoices WHERE idempotency_key = ?').get(p.idempotency_key);
      if (existing) return { id: existing.id, bill_number: existing.bill_number, duplicate: true };

      const settings = db.prepare('SELECT * FROM business_settings WHERE business_id = ?').get(bId);
      const billNumber = `${settings.invoice_prefix}-${settings.financial_year}-${String(settings.next_invoice_number).padStart(4, '0')}`;
      db.prepare('UPDATE business_settings SET next_invoice_number = next_invoice_number + 1, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE business_id = ?').run(bId);

      const grandTotal = Number(p.grand_total);
      const paidAmount = Number(p.paid_amount);
      const dueAmount = Math.max(0, grandTotal - paidAmount);
      const paymentStatus = dueAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
      const invoiceId = crypto.randomUUID();

      db.prepare(
        `INSERT INTO invoices (
          id, business_id, bill_number, idempotency_key, customer_id,
          customer_name_snapshot, customer_mobile_snapshot, customer_address_snapshot,
          price_tier, subtotal, discount_amount, tax_amount, grand_total,
          paid_amount, due_amount, payment_method, payment_status, invoice_language, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        invoiceId, bId, billNumber, p.idempotency_key, p.customer_id || null,
        p.customer_name || 'Walk-in Customer', p.customer_mobile || '', p.customer_address || '',
        p.price_tier || 'retail', p.subtotal, p.discount_amount || 0, p.tax_amount || 0, grandTotal,
        paidAmount, dueAmount, p.payment_method, paymentStatus, p.invoice_language || 'gu', p.notes || '', req.user.id
      );

      for (const it of p.items) {
        const inv = db.prepare('SELECT available_qty FROM inventory WHERE product_id = ? AND business_id = ?').get(it.product_id, bId);
        if (!inv || inv.available_qty < it.base_qty_deducted) {
          throw new Error(`Insufficient stock for ${it.product_name_en}`);
        }
        const nextQty = inv.available_qty - it.base_qty_deducted;
        db.prepare('UPDATE inventory SET available_qty = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE product_id = ?').run(nextQty, it.product_id);

        db.prepare(
          `INSERT INTO invoice_items (
            id, invoice_id, product_id, product_name_gu_snapshot, product_name_en_snapshot,
            unit, quantity, box_count, kg_weight, unit_price, discount_amount, line_total, base_qty_deducted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(), invoiceId, it.product_id, it.product_name_gu, it.product_name_en,
          it.unit, it.quantity, it.box_count || 0, it.kg_weight || 0, it.unit_price, it.discount_amount || 0, it.line_total, it.base_qty_deducted
        );

        db.prepare(
          `INSERT INTO stock_movements (id, business_id, product_id, movement_type, qty_delta, unit, qty_in_base_unit, balance_after, reference_type, reference_id, reason, created_by)
           VALUES (?, ?, ?, 'sale', ?, ?, ?, ?, 'invoice', ?, ?, ?)`
        ).run(crypto.randomUUID(), bId, it.product_id, -it.base_qty_deducted, it.unit, -it.base_qty_deducted, nextQty, invoiceId, `Bill ${billNumber}`, req.user.id);
      }

      if (p.customer_id) {
        const cust = db.prepare('SELECT outstanding_balance FROM customers WHERE id = ?').get(p.customer_id);
        const newBal = cust.outstanding_balance + dueAmount;
        db.prepare('UPDATE customers SET outstanding_balance = ?, total_purchases = total_purchases + ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ?')
          .run(newBal, grandTotal, p.customer_id);
        db.prepare('INSERT INTO customer_ledger (id, business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note) VALUES (?, ?, ?, \'invoice_debit\', ?, ?, 0, ?, ?)')
          .run(crypto.randomUUID(), bId, p.customer_id, invoiceId, grandTotal, newBal + paidAmount, `Bill ${billNumber}`);
        if (paidAmount > 0) {
          db.prepare('INSERT INTO customer_ledger (id, business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note) VALUES (?, ?, ?, \'payment_credit\', ?, 0, ?, ?, ?)')
            .run(crypto.randomUUID(), bId, p.customer_id, invoiceId, paidAmount, newBal, `Payment on ${billNumber}`);
        }
      }

      if (paidAmount > 0) {
        const payMethod = ['cash', 'upi', 'bank_transfer'].includes(p.payment_method) ? p.payment_method : 'cash';
        db.prepare(
          `INSERT INTO payments (id, business_id, customer_id, invoice_id, idempotency_key, amount, payment_method, reference_note, is_verified, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), bId, p.customer_id || null, invoiceId, crypto.randomUUID(), paidAmount, payMethod, `Bill ${billNumber}`, payMethod === 'cash' ? 1 : 0, req.user.id);
      }

      db.prepare('INSERT INTO audit_logs (id, business_id, actor_id, action, entity_type, entity_id, new_data) VALUES (?, ?, ?, \'invoice_created\', \'invoice\', ?, ?)')
        .run(crypto.randomUUID(), bId, req.user.id, invoiceId, JSON.stringify({ bill_number: billNumber, grand_total: grandTotal }));

      return { id: invoiceId, bill_number: billNumber, duplicate: false };
    });

    try {
      res.json(run());
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Cancel Invoice (Admin, atomic reversal, never deletes)
  app.post('/api/invoices/:id/cancel', auth, requireAdmin, (req, res) => {
    const bId = req.user.business_id;
    const reason = req.body.reason || 'Cancelled by admin';
    const run = db.transaction(() => {
      const inv = db.prepare('SELECT * FROM invoices WHERE id = ? AND business_id = ?').get(req.params.id, bId);
      if (!inv) throw new Error('Invoice not found');
      if (inv.status === 'cancelled') throw new Error('Invoice already cancelled');

      db.prepare("UPDATE invoices SET status = 'cancelled', cancelled_reason = ?, cancelled_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), cancelled_by = ? WHERE id = ?")
        .run(reason, req.user.id, inv.id);

      const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(inv.id);
      for (const it of items) {
        db.prepare('UPDATE inventory SET available_qty = available_qty + ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE product_id = ?')
          .run(it.base_qty_deducted, it.product_id);
        const stock = db.prepare('SELECT available_qty FROM inventory WHERE product_id = ?').get(it.product_id);
        db.prepare(
          `INSERT INTO stock_movements (id, business_id, product_id, movement_type, qty_delta, unit, qty_in_base_unit, balance_after, reference_type, reference_id, reason, created_by)
           VALUES (?, ?, ?, 'sale_reversal', ?, ?, ?, ?, 'invoice_cancel', ?, ?, ?)`
        ).run(crypto.randomUUID(), bId, it.product_id, it.base_qty_deducted, it.unit, it.base_qty_deducted, stock.available_qty, inv.id, `Cancelled ${inv.bill_number}: ${reason}`, req.user.id);
      }

      if (inv.customer_id) {
        const cust = db.prepare('SELECT outstanding_balance, total_purchases FROM customers WHERE id = ?').get(inv.customer_id);
        const newBal = cust.outstanding_balance - inv.due_amount;
        db.prepare('UPDATE customers SET outstanding_balance = ?, total_purchases = MAX(0, total_purchases - ?), updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ?')
          .run(newBal, inv.grand_total, inv.customer_id);
        db.prepare('INSERT INTO customer_ledger (id, business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note) VALUES (?, ?, ?, \'invoice_reversal\', ?, 0, ?, ?, ?)')
          .run(crypto.randomUUID(), bId, inv.customer_id, inv.id, inv.due_amount, newBal, `Cancelled ${inv.bill_number}`);
      }

      db.prepare('INSERT INTO audit_logs (id, business_id, actor_id, action, entity_type, entity_id, new_data) VALUES (?, ?, ?, \'invoice_cancelled\', \'invoice\', ?, ?)')
        .run(crypto.randomUUID(), bId, req.user.id, inv.id, JSON.stringify({ reason }));
    });
    try {
      run();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Record Customer Payment (Atomic)
  app.post('/api/payments', auth, (req, res) => {
    const bId = req.user.business_id;
    const { customer_id, invoice_id, amount, payment_method, note, idempotency_key } = req.body;
    const run = db.transaction(() => {
      const existing = db.prepare('SELECT id FROM payments WHERE idempotency_key = ?').get(idempotency_key);
      if (existing) return existing.id;

      const payId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO payments (id, business_id, customer_id, invoice_id, idempotency_key, amount, payment_method, reference_note, is_verified, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(payId, bId, customer_id || null, invoice_id || null, idempotency_key, amount, payment_method, note || '', payment_method === 'cash' ? 1 : 0, req.user.id);

      if (invoice_id) {
        const inv = db.prepare('SELECT grand_total, paid_amount FROM invoices WHERE id = ?').get(invoice_id);
        const newPaid = Math.min(inv.grand_total, inv.paid_amount + amount);
        const newDue = Math.max(0, inv.grand_total - newPaid);
        db.prepare('UPDATE invoices SET paid_amount = ?, due_amount = ?, payment_status = ? WHERE id = ?')
          .run(newPaid, newDue, newDue === 0 ? 'paid' : 'partial', invoice_id);
      }

      if (customer_id) {
        const cust = db.prepare('SELECT outstanding_balance FROM customers WHERE id = ?').get(customer_id);
        const newBal = cust.outstanding_balance - amount;
        db.prepare('UPDATE customers SET outstanding_balance = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ?').run(newBal, customer_id);
        db.prepare('INSERT INTO customer_ledger (id, business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note) VALUES (?, ?, ?, \'payment_credit\', ?, 0, ?, ?, ?)')
          .run(crypto.randomUUID(), bId, customer_id, payId, amount, newBal, note || 'Payment received');
      }

      db.prepare('INSERT INTO audit_logs (id, business_id, actor_id, action, entity_type, entity_id, new_data) VALUES (?, ?, ?, \'payment_recorded\', \'payment\', ?, ?)')
        .run(crypto.randomUUID(), bId, req.user.id, payId, JSON.stringify({ amount, method: payment_method }));

      return payId;
    });
    res.json({ id: run() });
  });

  app.patch('/api/payments/:id/verify', auth, requireAdmin, (req, res) => {
    db.prepare('UPDATE payments SET is_verified = 1 WHERE id = ? AND business_id = ?').run(req.params.id, req.user.business_id);
    res.json({ ok: true });
  });

  // Settings (Admin)
  app.put('/api/settings', auth, requireAdmin, (req, res) => {
    const bId = req.user.business_id;
    const { business: biz, settings: s } = req.body;
    db.transaction(() => {
      if (biz) {
        db.prepare('UPDATE businesses SET name_gu = ?, name_en = ?, logo_url = ?, updated_at = strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\') WHERE id = ?')
          .run(biz.name_gu, biz.name_en, biz.logo_url || null, bId);
      }
      if (s) {
        db.prepare(
          `UPDATE business_settings SET address = ?, mobile_1 = ?, mobile_2 = ?, gst_number = ?,
           invoice_prefix = ?, financial_year = ?, default_language = ?, default_invoice_language = ?,
           default_invoice_style = ?, printer_paper_size = ?, tax_enabled = ?, default_tax_rate = ?,
           terms_gu = ?, terms_en = ?, backup_dir = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE business_id = ?`
        ).run(
          s.address || '', s.mobile_1 || '', s.mobile_2 || '', s.gst_number || '',
          s.invoice_prefix || 'MMG', s.financial_year || '2026-27', s.default_language || 'gu',
          s.default_invoice_language || 'gu', s.default_invoice_style || 'traditional',
          s.printer_paper_size || 'A4', s.tax_enabled ? 1 : 0, s.default_tax_rate || 0,
          s.terms_gu || '', s.terms_en || '', s.backup_dir || '', bId
        );
      }
    })();
    res.json({ ok: true });
  });

  // Users (Admin)
  app.post('/api/users', auth, requireAdmin, (req, res) => {
    const { username, full_name, password, role } = req.body;
    if (!username || !password || String(password).length < 4) {
      return res.status(400).json({ error: 'Username and password (min 4 chars) required' });
    }
    const id = crypto.randomUUID();
    try {
      db.prepare(
        `INSERT INTO users (id, business_id, username, full_name, password_hash, role)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, req.user.business_id, String(username).trim().toLowerCase(), full_name || username, hashPassword(password), role === 'admin' ? 'admin' : 'staff');
      res.json({ id });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.patch('/api/users/:id', auth, requireAdmin, (req, res) => {
    const { role, is_active } = req.body;
    db.prepare('UPDATE users SET role = COALESCE(?, role), is_active = COALESCE(?, is_active) WHERE id = ? AND business_id = ?')
      .run(role || null, typeof is_active === 'boolean' ? (is_active ? 1 : 0) : null, req.params.id, req.user.business_id);
    res.json({ ok: true });
  });

  // Backups (Admin)
  app.post('/api/backups/create', auth, requireAdmin, async (req, res) => {
    try {
      const settings = db.prepare('SELECT backup_dir FROM business_settings WHERE business_id = ?').get(req.user.business_id);
      const customDir = req.body.backup_dir || settings?.backup_dir || '';
      const result = await createVerifiedBackup(db, req.user.business_id, customDir, 'sqlite_manual', req.user.id);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/backups/download/:id', auth, requireAdmin, (req, res) => {
    const row = db.prepare('SELECT file_path FROM backup_history WHERE id = ? AND business_id = ?').get(req.params.id, req.user.business_id);
    if (!row || !row.file_path || !fs.existsSync(row.file_path)) {
      return res.status(404).json({ error: 'Backup file not found on disk' });
    }
    res.download(row.file_path);
  });

  app.post('/api/backups/restore', auth, requireAdmin, async (req, res) => {
    try {
      const { base64Db } = req.body;
      if (!base64Db) return res.status(400).json({ error: 'Missing backup file data' });
      const tmpPath = path.join(os.tmpdir(), `meldi-restore-${Date.now()}.db`);
      fs.writeFileSync(tmpPath, Buffer.from(base64Db, 'base64'));
      const valid = verifySqliteIntegrity(tmpPath);
      if (!valid) {
        fs.unlinkSync(tmpPath);
        return res.status(400).json({ error: 'Backup file failed SQLite integrity_check' });
      }
      // Safety backup before restore
      await createVerifiedBackup(db, req.user.business_id, '', 'sqlite_manual', req.user.id);
      const activeDbPath = dbPath || getDbPath();
      db.pragma('wal_checkpoint(TRUNCATE)');
      fs.copyFileSync(tmpPath, activeDbPath);
      fs.unlinkSync(tmpPath);
      res.json({ ok: true, restartRecommended: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Serve built React app for desktop & mobile Wi-Fi
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  const scheduler = startDailyBackupScheduler(db);

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Maa Meldi Billing local server running on http://127.0.0.1:${port}`);
    for (const u of getLanUrls(port)) {
      console.log(`LAN Wi-Fi Access: ${u}`);
    }
  });

  return {
    app,
    db,
    server,
    close: () => {
      clearInterval(scheduler);
      server.close();
      db.close();
    }
  };
}

// Start directly if run via `node server/index.js`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer();
}
