import { openDB, type IDBPDatabase } from 'idb';
import type {
  Business,
  BusinessSettings,
  Customer,
  CustomerLedgerEntry,
  Invoice,
  Payment,
  Product,
  ProductCategory,
  Purchase,
  StockMovement,
  SyncQueueItem
} from '@/types/database';

const DB_NAME = 'maa_majic_billing_db';
const DB_VERSION = 1;

interface AppDB {
  preferences: { key: string; value: unknown };
  business: { key: string; value: Business };
  settings: { key: string; value: BusinessSettings };
  categories: { key: string; value: ProductCategory };
  products: { key: string; value: Product };
  customers: { key: string; value: Customer };
  invoices: { key: string; value: Invoice };
  payments: { key: string; value: Payment };
  purchases: { key: string; value: Purchase };
  stock_movements: { key: string; value: StockMovement };
  customer_ledger: { key: string; value: CustomerLedgerEntry };
  sync_queue: { key: string; value: SyncQueueItem };
}

let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

function getDb(): Promise<IDBPDatabase<AppDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AppDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const stores: Array<keyof AppDB> = [
          'preferences',
          'business',
          'settings',
          'categories',
          'products',
          'customers',
          'invoices',
          'payments',
          'purchases',
          'stock_movements',
          'customer_ledger',
          'sync_queue'
        ];
        for (const name of stores) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name);
          }
        }
      }
    });
  }
  return dbPromise;
}

export async function getPref<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb();
  const val = await db.get('preferences', key);
  return val !== undefined ? (val as T) : fallback;
}

export async function setPref<T>(key: string, value: T): Promise<void> {
  const db = await getDb();
  await db.put('preferences', value, key);
}

type EntityStore =
  | 'business'
  | 'settings'
  | 'categories'
  | 'products'
  | 'customers'
  | 'invoices'
  | 'payments'
  | 'purchases'
  | 'stock_movements'
  | 'customer_ledger'
  | 'sync_queue';

export async function getAllCached<T>(store: EntityStore): Promise<T[]> {
  const db = await getDb();
  return (await db.getAll(store)) as T[];
}

export async function putCached<T extends { id?: string; business_id?: string }>(
  store: EntityStore,
  item: T,
  explicitKey?: string
): Promise<void> {
  const db = await getDb();
  const key = explicitKey ?? item.id ?? item.business_id;
  if (!key) throw new Error(`Missing key for IndexedDB store ${store}`);
  await db.put(store, item as never, key);
}

export async function replaceAllCached<T extends { id?: string; business_id?: string }>(
  store: EntityStore,
  items: T[]
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(store, 'readwrite');
  await tx.store.clear();
  for (const item of items) {
    const key = item.id ?? item.business_id;
    if (key) await tx.store.put(item as never, key);
  }
  await tx.done;
}

export async function enqueueSyncItem(item: SyncQueueItem): Promise<void> {
  const db = await getDb();
  await db.put('sync_queue', item, item.id);
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const db = await getDb();
  const items = await db.getAll('sync_queue');
  return items.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function removeSyncItem(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('sync_queue', id);
}

export async function updateSyncItemError(id: string, error: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get('sync_queue', id);
  if (existing) {
    existing.attempts += 1;
    existing.last_error = error;
    await db.put('sync_queue', existing, id);
  }
}
