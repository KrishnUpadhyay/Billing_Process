export type Language = 'gu' | 'en';
export type UserRole = 'admin' | 'staff';
export type StockUnit = 'box' | 'kg' | 'gram' | 'packet' | 'piece';
export type PriceTier = 'retail' | 'wholesale';
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'credit' | 'mixed';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type InvoiceStatus = 'completed' | 'cancelled';
export type InvoiceStyle = 'traditional' | 'modern';
export type PaperSize = 'A4' | 'A5' | '58mm' | '80mm';
export type SyncState = 'online' | 'offline' | 'syncing' | 'synced' | 'sync_failed';

export interface LocalUser {
  id: string;
  business_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  preferred_language: Language;
}

export interface NetworkInfo {
  port: number;
  lanUrls: string[];
  dbPath: string;
  defaultBackupDir: string;
}

export interface Business {
  id: string;
  name_gu: string;
  name_en: string;
  category: string;
  logo_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessSettings {
  business_id: string;
  address: string;
  mobile_1: string;
  mobile_2: string;
  gst_number: string;
  invoice_prefix: string;
  financial_year: string;
  next_invoice_number: number;
  default_language: Language;
  default_invoice_language: Language;
  default_invoice_style: InvoiceStyle;
  printer_paper_size: PaperSize;
  tax_enabled: boolean;
  default_tax_rate: number;
  terms_gu: string;
  terms_en: string;
  backup_dir?: string;
  dark_mode?: boolean;
  updated_at: string;
}

export interface BusinessMember {
  id: string;
  business_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface ProductCategory {
  id: string;
  business_id: string;
  name_gu: string;
  name_en: string;
  sort_order: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  business_id: string;
  category_id: string | null;
  name_gu: string;
  name_en: string;
  sku: string;
  barcode?: string | null;
  image_url?: string | null;
  purchase_price: number;
  retail_price: number;
  wholesale_price: number;
  stock_unit: StockUnit;
  kg_per_box: number;
  low_stock_alert: number;
  needs_verification: boolean;
  is_active: boolean;
  available_qty: number;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  id: string;
  business_id: string;
  product_id: string;
  movement_type: 'purchase' | 'sale' | 'adjustment_in' | 'adjustment_out' | 'sale_reversal';
  qty_delta: number;
  unit: string;
  qty_in_base_unit: number;
  balance_after: number;
  reference_type?: string;
  reference_id?: string;
  reason: string;
  created_by?: string;
  created_at: string;
}

export interface Customer {
  id: string;
  business_id: string;
  name: string;
  mobile: string;
  address: string;
  customer_type: PriceTier;
  gst_number: string;
  outstanding_balance: number;
  total_purchases: number;
  is_walk_in: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  product_id: string;
  product_name_gu_snapshot: string;
  product_name_en_snapshot: string;
  unit: StockUnit;
  quantity: number;
  box_count: number;
  kg_weight: number;
  unit_price: number;
  discount_amount: number;
  line_total: number;
  base_qty_deducted: number;
}

export interface Invoice {
  id: string;
  business_id: string;
  bill_number: string;
  idempotency_key: string;
  customer_id: string | null;
  customer_name_snapshot: string;
  customer_mobile_snapshot: string;
  customer_address_snapshot: string;
  price_tier: PriceTier;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  grand_total: number;
  paid_amount: number;
  due_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  status: InvoiceStatus;
  invoice_language: Language;
  notes: string;
  cancelled_reason?: string | null;
  cancelled_at?: string | null;
  created_by?: string;
  created_at: string;
  pending_sync?: boolean;
  items?: InvoiceItem[];
}

export interface Payment {
  id: string;
  business_id: string;
  customer_id: string | null;
  invoice_id: string | null;
  idempotency_key: string;
  amount: number;
  payment_method: 'cash' | 'upi' | 'bank_transfer';
  reference_note: string;
  is_verified: boolean;
  created_by?: string;
  created_at: string;
  pending_sync?: boolean;
}

export interface CustomerLedgerEntry {
  id: string;
  business_id: string;
  customer_id: string;
  entry_type: 'invoice_debit' | 'payment_credit' | 'invoice_reversal';
  reference_id?: string;
  debit: number;
  credit: number;
  balance_after: number;
  note: string;
  created_at: string;
}

export interface PurchaseItem {
  id?: string;
  purchase_id?: string;
  product_id: string;
  quantity: number;
  unit: StockUnit;
  unit_cost: number;
  line_total: number;
  base_qty_added: number;
}

export interface Purchase {
  id: string;
  business_id: string;
  supplier_name: string;
  supplier_bill_no: string;
  purchase_date: string;
  total_amount: number;
  notes: string;
  created_at: string;
  items?: PurchaseItem[];
}

export interface AuditLog {
  id: string;
  business_id: string;
  actor_id?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  old_data?: string;
  new_data?: string;
  created_at: string;
}

export interface BackupHistoryItem {
  id: string;
  business_id: string;
  export_type: 'sqlite_auto' | 'sqlite_manual' | 'json' | 'csv';
  file_path: string;
  verified: boolean;
  record_counts: Record<string, number>;
  created_at: string;
}

export interface SyncQueueItem {
  id: string;
  type: 'create_invoice' | 'record_payment';
  idempotency_key: string;
  payload: unknown;
  created_at: string;
  attempts: number;
  last_error?: string;
}
