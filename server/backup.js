import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDefaultBackupDir } from './db.js';

function getISTTimestampForFile(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}_${get('hour')}-${get('minute')}-${get('second')}`;
}

export function verifySqliteIntegrity(filePath) {
  const testDb = new Database(filePath, { readonly: true });
  try {
    const res = testDb.pragma('integrity_check', { simple: true });
    return res === 'ok';
  } finally {
    testDb.close();
  }
}

export async function createVerifiedBackup(db, businessId, customDir, exportType = 'sqlite_manual', actorId = null) {
  const targetDir = customDir && customDir.trim() ? customDir.trim() : getDefaultBackupDir();
  fs.mkdirSync(targetDir, { recursive: true });

  const stamp = getISTTimestampForFile();
  const fileName = `maa-meldi-backup-${stamp}.db`;
  const destPath = path.join(targetDir, fileName);

  await db.backup(destPath);
  const ok = verifySqliteIntegrity(destPath);
  if (!ok) {
    fs.unlinkSync(destPath);
    throw new Error('Backup integrity check failed');
  }

  const counts = {
    products: db.prepare('SELECT COUNT(*) as c FROM products WHERE business_id = ?').get(businessId).c,
    customers: db.prepare('SELECT COUNT(*) as c FROM customers WHERE business_id = ?').get(businessId).c,
    invoices: db.prepare('SELECT COUNT(*) as c FROM invoices WHERE business_id = ?').get(businessId).c
  };

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO backup_history (id, business_id, export_type, file_path, verified, record_counts, created_by)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  ).run(id, businessId, exportType, destPath, JSON.stringify(counts), actorId);

  return { id, filePath: destPath, verified: true, recordCounts: counts };
}

export function startDailyBackupScheduler(db) {
  const runCheck = async () => {
    try {
      const biz = db.prepare('SELECT id FROM businesses LIMIT 1').get();
      if (!biz) return;
      const settings = db.prepare('SELECT backup_dir FROM business_settings WHERE business_id = ?').get(biz.id);
      const todayPrefix = getISTTimestampForFile().slice(0, 10);
      const existingToday = db
        .prepare("SELECT 1 FROM backup_history WHERE business_id = ? AND export_type = 'sqlite_auto' AND file_path LIKE ? LIMIT 1")
        .get(biz.id, `%${todayPrefix}%`);
      if (!existingToday) {
        await createVerifiedBackup(db, biz.id, settings?.backup_dir || '', 'sqlite_auto', null);
      }
    } catch (err) {
      console.error('Auto daily backup error:', err);
    }
  };

  setTimeout(() => void runCheck(), 5000);
  return setInterval(() => void runCheck(), 6 * 60 * 60 * 1000);
}
