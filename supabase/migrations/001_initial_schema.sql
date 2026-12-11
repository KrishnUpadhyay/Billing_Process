-- ============================================================================
-- Maa Meldi Gruh Udyog — Billing & Inventory Management Database Schema
-- Migration 001: Normalized Tables, Constraints, and Indexes
-- All timestamps stored in UTC (TIMESTAMPTZ) and displayed in Asia/Kolkata (IST)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Businesses
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_gu TEXT NOT NULL DEFAULT 'માઁ મેલડી ગૃહ ઉદ્યોગ',
  name_en TEXT NOT NULL DEFAULT 'Maa Meldi Gruh Udyog',
  category TEXT NOT NULL DEFAULT 'Papad & Snacks, Wholesale and Retail',
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User Profiles (linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'gu' CHECK (preferred_language IN ('gu', 'en')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Business Members (Multi-device & Role-Based Access)
CREATE TABLE IF NOT EXISTS public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, user_id)
);

-- 4. Business Settings
CREATE TABLE IF NOT EXISTS public.business_settings (
  business_id UUID PRIMARY KEY REFERENCES public.businesses(id) ON DELETE RESTRICT,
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
  tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0.00 CHECK (default_tax_rate >= 0 AND default_tax_rate <= 100),
  terms_gu TEXT NOT NULL DEFAULT '• વેચેલો માલ પાછો લેવામાં આવશે નહીં.\n• બિલની રકમ સમયસર ચૂકવવી.',
  terms_en TEXT NOT NULL DEFAULT '• Goods once sold will not be taken back.\n• Please pay the bill amount on time.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Product Categories
CREATE TABLE IF NOT EXISTS public.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  name_gu TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Products
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  category_id UUID REFERENCES public.product_categories(id) ON DELETE SET NULL,
  name_gu TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sku TEXT NOT NULL,
  barcode TEXT,
  image_url TEXT,
  purchase_price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
  retail_price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (retail_price >= 0),
  wholesale_price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (wholesale_price >= 0),
  stock_unit TEXT NOT NULL DEFAULT 'kg' CHECK (stock_unit IN ('box', 'kg', 'gram', 'packet', 'piece')),
  kg_per_box NUMERIC(10,3) NOT NULL DEFAULT 1.000 CHECK (kg_per_box > 0),
  low_stock_alert NUMERIC(12,3) NOT NULL DEFAULT 5.000 CHECK (low_stock_alert >= 0),
  needs_verification BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, sku)
);

-- 7. Inventory (1:1 current stock per product; prevents negative stock)
CREATE TABLE IF NOT EXISTS public.inventory (
  product_id UUID PRIMARY KEY REFERENCES public.products(id) ON DELETE RESTRICT,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  available_qty NUMERIC(14,3) NOT NULL DEFAULT 0.000 CHECK (available_qty >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Stock Movements Ledger
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'sale', 'adjustment_in', 'adjustment_out', 'sale_reversal')),
  qty_delta NUMERIC(14,3) NOT NULL,
  unit TEXT NOT NULL,
  qty_in_base_unit NUMERIC(14,3) NOT NULL,
  balance_after NUMERIC(14,3) NOT NULL CHECK (balance_after >= 0),
  reference_type TEXT,
  reference_id UUID,
  reason TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  mobile TEXT,
  address TEXT DEFAULT '',
  customer_type TEXT NOT NULL DEFAULT 'retail' CHECK (customer_type IN ('retail', 'wholesale')),
  gst_number TEXT DEFAULT '',
  outstanding_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_purchases NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  is_walk_in BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_business_mobile_unique
  ON public.customers (business_id, mobile)
  WHERE mobile IS NOT NULL AND mobile <> '';

-- 10. Invoices
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  bill_number TEXT NOT NULL,
  idempotency_key UUID NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE RESTRICT,
  customer_name_snapshot TEXT NOT NULL,
  customer_mobile_snapshot TEXT DEFAULT '',
  customer_address_snapshot TEXT DEFAULT '',
  price_tier TEXT NOT NULL DEFAULT 'retail' CHECK (price_tier IN ('retail', 'wholesale')),
  subtotal NUMERIC(14,2) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
  grand_total NUMERIC(14,2) NOT NULL CHECK (grand_total >= 0),
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (paid_amount >= 0),
  due_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (due_amount >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'credit', 'mixed')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
  invoice_language TEXT NOT NULL DEFAULT 'gu' CHECK (invoice_language IN ('gu', 'en')),
  notes TEXT DEFAULT '',
  cancelled_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  cancelled_by UUID REFERENCES auth.users(id),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, bill_number)
);

-- 11. Invoice Items (Preserves historical snapshots even if products change later)
CREATE TABLE IF NOT EXISTS public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name_gu_snapshot TEXT NOT NULL,
  product_name_en_snapshot TEXT NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('box', 'kg', 'gram', 'packet', 'piece')),
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  box_count NUMERIC(12,3) NOT NULL DEFAULT 0,
  kg_weight NUMERIC(12,3) NOT NULL DEFAULT 0,
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  line_total NUMERIC(14,2) NOT NULL CHECK (line_total >= 0),
  base_qty_deducted NUMERIC(14,3) NOT NULL CHECK (base_qty_deducted >= 0)
);

-- 12. Payments
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  customer_id UUID REFERENCES public.customers(id) ON DELETE RESTRICT,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE RESTRICT,
  idempotency_key UUID NOT NULL UNIQUE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'bank_transfer')),
  reference_note TEXT DEFAULT '',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Customer Ledger
CREATE TABLE IF NOT EXISTS public.customer_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('invoice_debit', 'payment_credit', 'invoice_reversal')),
  reference_id UUID,
  debit NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (debit >= 0),
  credit NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (credit >= 0),
  balance_after NUMERIC(14,2) NOT NULL,
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Purchases
CREATE TABLE IF NOT EXISTS public.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  supplier_name TEXT NOT NULL,
  supplier_bill_no TEXT DEFAULT '',
  purchase_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_amount NUMERIC(14,2) NOT NULL CHECK (total_amount >= 0),
  notes TEXT DEFAULT '',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Purchase Items
CREATE TABLE IF NOT EXISTS public.purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  unit_cost NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
  line_total NUMERIC(14,2) NOT NULL CHECK (line_total >= 0)
);

-- 16. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  actor_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Backup History
CREATE TABLE IF NOT EXISTS public.backup_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  export_type TEXT NOT NULL CHECK (export_type IN ('json', 'csv')),
  record_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_products_business ON public.products(business_id, is_active);
CREATE INDEX IF NOT EXISTS idx_inventory_business ON public.inventory(business_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements(business_id, product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_business ON public.customers(business_id, is_active);
CREATE INDEX IF NOT EXISTS idx_invoices_business_date ON public.invoices(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON public.invoices(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON public.invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_business_date ON public.payments(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_customer ON public.customer_ledger(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_business_date ON public.audit_logs(business_id, created_at DESC);
