import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createServer } from './index.js';
import { verifySqliteIntegrity } from './backup.js';

let srv;
let baseUrl;
let token;
let tmpDir;

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meldi-test-'));
  const dbPath = path.join(tmpDir, 'billing.db');
  const port = 47999;
  srv = createServer({ dbPath, port });
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(() => {
  if (srv) srv.close();
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function req(p, opts = {}) {
  const res = await fetch(`${baseUrl}${p}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {})
    }
  });
  const body = await res.json();
  return { status: res.status, body };
}

describe('Local SQLite + Express API End-to-End', () => {
  it('bootstraps business and seeds 11 Gujarati products', async () => {
    const st = await req('/api/status');
    expect(st.body.initialized).toBe(false);

    const boot = await req('/api/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ username: 'owner', password: 'secret123', ownerName: 'Kishu' })
    });
    expect(boot.status).toBe(200);
    expect(boot.body.token).toBeTruthy();
    token = boot.body.token;

    const data = await req('/api/data');
    expect(data.body.products).toHaveLength(11);
    expect(data.body.products[0].available_qty).toBe(0);
  });

  it('rejects invalid password and accepts valid login', async () => {
    const bad = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'owner', password: 'wrong' })
    });
    expect(bad.status).toBe(401);

    const good = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'owner', password: 'secret123' })
    });
    expect(good.status).toBe(200);
  });

  it('adjusts stock, creates customer, bills atomically, prevents duplicate, and cancels with reversal', async () => {
    const data1 = await req('/api/data');
    const prod = data1.body.products[0];

    // Add 20 kg stock
    const adj = await req('/api/stock/adjust', {
      method: 'POST',
      body: JSON.stringify({ product_id: prod.id, qty_delta: 20, unit: 'kg', reason: 'Opening' })
    });
    expect(adj.body.available_qty).toBe(20);

    // Create customer
    const cust = await req('/api/customers', {
      method: 'POST',
      body: JSON.stringify({ name: 'Rameshbhai', mobile: '9876543210', customer_type: 'wholesale' })
    });
    expect(cust.status).toBe(200);

    // Create invoice (deducts 5 kg, partial payment)
    const idemKey = crypto.randomUUID();
    const invPayload = {
      idempotency_key: idemKey,
      customer_id: cust.body.id,
      customer_name: cust.body.name,
      subtotal: 500,
      grand_total: 500,
      paid_amount: 200,
      payment_method: 'cash',
      items: [
        {
          product_id: prod.id,
          product_name_gu: prod.name_gu,
          product_name_en: prod.name_en,
          unit: 'kg',
          quantity: 5,
          box_count: 0.5,
          kg_weight: 5,
          unit_price: 100,
          discount_amount: 0,
          line_total: 500,
          base_qty_deducted: 5
        }
      ]
    };

    const inv1 = await req('/api/invoices', { method: 'POST', body: JSON.stringify(invPayload) });
    expect(inv1.status).toBe(200);
    expect(inv1.body.duplicate).toBe(false);

    // Duplicate submission with same idempotency_key returns existing bill without deducting stock again
    const invDup = await req('/api/invoices', { method: 'POST', body: JSON.stringify(invPayload) });
    expect(invDup.body.duplicate).toBe(true);
    expect(invDup.body.bill_number).toBe(inv1.body.bill_number);

    const data2 = await req('/api/data');
    const updatedProd = data2.body.products.find((p) => p.id === prod.id);
    expect(updatedProd.available_qty).toBe(15);

    const updatedCust = data2.body.customers.find((c) => c.id === cust.body.id);
    expect(updatedCust.outstanding_balance).toBe(300);

    // Cancel invoice & verify reversal
    const cancelRes = await req(`/api/invoices/${inv1.body.id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Test reversal' })
    });
    expect(cancelRes.status).toBe(200);

    const data3 = await req('/api/data');
    expect(data3.body.products.find((p) => p.id === prod.id).available_qty).toBe(20);
    expect(data3.body.customers.find((c) => c.id === cust.body.id).outstanding_balance).toBe(0);
  });

  it('creates a verified SQLite backup', async () => {
    const bakDir = path.join(tmpDir, 'bak');
    const res = await req('/api/backups/create', {
      method: 'POST',
      body: JSON.stringify({ backup_dir: bakDir })
    });
    expect(res.status).toBe(200);
    expect(res.body.verified).toBe(true);
    expect(verifySqliteIntegrity(res.body.filePath)).toBe(true);
  });
});
