-- ============================================================================
-- Maa Meldi Gruh Udyog — Migration 002: Row Level Security & Atomic RPCs
-- ============================================================================

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.is_business_member(b_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = b_id
      AND user_id = auth.uid()
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_business_admin(b_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = b_id
      AND user_id = auth.uid()
      AND role = 'admin'
      AND is_active = TRUE
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_history ENABLE ROW LEVEL SECURITY;

-- User Profiles: users manage only their own profile
CREATE POLICY user_profiles_select ON public.user_profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY user_profiles_insert ON public.user_profiles FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY user_profiles_update ON public.user_profiles FOR UPDATE USING (id = auth.uid());

-- Businesses
CREATE POLICY businesses_select ON public.businesses FOR SELECT USING (public.is_business_member(id));
CREATE POLICY businesses_update ON public.businesses FOR UPDATE USING (public.is_business_admin(id));

-- Business Members
CREATE POLICY members_select ON public.business_members FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY members_insert ON public.business_members FOR INSERT WITH CHECK (public.is_business_admin(business_id));
CREATE POLICY members_update ON public.business_members FOR UPDATE USING (public.is_business_admin(business_id));

-- Business Settings
CREATE POLICY settings_select ON public.business_settings FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY settings_update ON public.business_settings FOR UPDATE USING (public.is_business_admin(business_id));

-- Product Categories
CREATE POLICY categories_select ON public.product_categories FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY categories_insert ON public.product_categories FOR INSERT WITH CHECK (public.is_business_admin(business_id));
CREATE POLICY categories_update ON public.product_categories FOR UPDATE USING (public.is_business_admin(business_id));

-- Products (No DELETE policy: archive with is_active = FALSE)
CREATE POLICY products_select ON public.products FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY products_insert ON public.products FOR INSERT WITH CHECK (public.is_business_admin(business_id));
CREATE POLICY products_update ON public.products FOR UPDATE USING (public.is_business_admin(business_id));

-- Inventory
CREATE POLICY inventory_select ON public.inventory FOR SELECT USING (public.is_business_member(business_id));

-- Stock Movements (Append-only)
CREATE POLICY stock_movements_select ON public.stock_movements FOR SELECT USING (public.is_business_member(business_id));

-- Customers (No DELETE policy: archive with is_active = FALSE)
CREATE POLICY customers_select ON public.customers FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY customers_insert ON public.customers FOR INSERT WITH CHECK (public.is_business_member(business_id));
CREATE POLICY customers_update ON public.customers FOR UPDATE USING (public.is_business_member(business_id));

-- Invoices & Items (No DELETE policy: use cancel_invoice_atomic)
CREATE POLICY invoices_select ON public.invoices FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY invoice_items_select ON public.invoice_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND public.is_business_member(i.business_id))
);

-- Payments & Customer Ledger (Append-only)
CREATE POLICY payments_select ON public.payments FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY ledger_select ON public.customer_ledger FOR SELECT USING (public.is_business_member(business_id));

-- Purchases & Items (Append-only)
CREATE POLICY purchases_select ON public.purchases FOR SELECT USING (public.is_business_member(business_id));
CREATE POLICY purchase_items_select ON public.purchase_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.purchases p WHERE p.id = purchase_id AND public.is_business_member(p.business_id))
);

-- Audit Logs & Backup History
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT USING (public.is_business_admin(business_id));
CREATE POLICY backup_history_select ON public.backup_history FOR SELECT USING (public.is_business_admin(business_id));
CREATE POLICY backup_history_insert ON public.backup_history FOR INSERT WITH CHECK (public.is_business_admin(business_id));

-- ============================================================================
-- RPC 1: Bootstrap initial business + 11 Gujarati products (0 stock/prices)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.bootstrap_business(
  p_name_gu TEXT DEFAULT 'માઁ મેલડી ગૃહ ઉદ્યોગ',
  p_name_en TEXT DEFAULT 'Maa Meldi Gruh Udyog',
  p_address TEXT DEFAULT '',
  p_mobile_1 TEXT DEFAULT '',
  p_mobile_2 TEXT DEFAULT '',
  p_gst_number TEXT DEFAULT '',
  p_invoice_prefix TEXT DEFAULT 'MMG',
  p_financial_year TEXT DEFAULT '2026-27',
  p_default_language TEXT DEFAULT 'gu',
  p_printer_paper_size TEXT DEFAULT 'A4',
  p_owner_name TEXT DEFAULT 'Owner'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_business UUID;
  v_business_id UUID;
  v_cat_papad UUID;
  v_cat_snacks UUID;
  v_prod_id UUID;
  v_seed RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT business_id INTO v_existing_business
  FROM public.business_members
  WHERE user_id = v_user_id AND is_active = TRUE
  LIMIT 1;

  IF v_existing_business IS NOT NULL THEN
    RETURN v_existing_business;
  END IF;

  INSERT INTO public.user_profiles (id, full_name, preferred_language)
  VALUES (v_user_id, p_owner_name, p_default_language)
  ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, preferred_language = EXCLUDED.preferred_language;

  INSERT INTO public.businesses (name_gu, name_en)
  VALUES (p_name_gu, p_name_en)
  RETURNING id INTO v_business_id;

  INSERT INTO public.business_members (business_id, user_id, role)
  VALUES (v_business_id, v_user_id, 'admin');

  INSERT INTO public.business_settings (
    business_id, address, mobile_1, mobile_2, gst_number,
    invoice_prefix, financial_year, default_language,
    default_invoice_language, printer_paper_size
  ) VALUES (
    v_business_id, p_address, p_mobile_1, p_mobile_2, p_gst_number,
    p_invoice_prefix, p_financial_year, p_default_language,
    p_default_language, p_printer_paper_size
  );

  INSERT INTO public.product_categories (business_id, name_gu, name_en, sort_order)
  VALUES (v_business_id, 'પાપડ', 'Papad', 1) RETURNING id INTO v_cat_papad;

  INSERT INTO public.product_categories (business_id, name_gu, name_en, sort_order)
  VALUES (v_business_id, 'નાસ્તા અને વેફર્સ', 'Snacks & Wafers', 2) RETURNING id INTO v_cat_snacks;

  -- Seed the 11 clearly readable products from the prompt with 0 stock and 0 prices
  FOR v_seed IN
    SELECT * FROM (VALUES
      ('મકાઈ પૌઆ', 'Makai Paua (Corn Flakes)', 'MMG-001', v_cat_snacks, 'kg', 10.000),
      ('ચીઝ બોલ', 'Cheese Ball', 'MMG-002', v_cat_snacks, 'kg', 5.000),
      ('મકાઈ વેફર્સ', 'Makai Wafers (Corn Wafers)', 'MMG-003', v_cat_snacks, 'kg', 10.000),
      ('મકાઈ પાપડ', 'Makai Papad (Corn Papad)', 'MMG-004', v_cat_papad, 'kg', 10.000),
      ('જાર (જુવાર) પાપડ', 'Jowar Papad', 'MMG-005', v_cat_papad, 'kg', 10.000),
      ('ચોખાના પાપડ', 'Chokha Papad (Rice Papad)', 'MMG-006', v_cat_papad, 'kg', 10.000),
      ('રાગીના પાપડ', 'Ragi Papad', 'MMG-007', v_cat_papad, 'kg', 10.000),
      ('ચકરી', 'Chakri', 'MMG-008', v_cat_snacks, 'kg', 10.000),
      ('બટાકા વેફર્સ', 'Bataka Wafers (Potato Wafers)', 'MMG-009', v_cat_snacks, 'kg', 10.000),
      ('અડદના પાપડ', 'Adad Papad (Urad Papad)', 'MMG-010', v_cat_papad, 'kg', 10.000),
      ('બટાકાની છીણ', 'Bataka Chhin (Potato Chivda/Shreds)', 'MMG-011', v_cat_snacks, 'kg', 10.000)
    ) AS t(name_gu, name_en, sku, cat_id, unit, kg_box)
  LOOP
    INSERT INTO public.products (
      business_id, category_id, name_gu, name_en, sku,
      purchase_price, retail_price, wholesale_price,
      stock_unit, kg_per_box, low_stock_alert, needs_verification
    ) VALUES (
      v_business_id, v_seed.cat_id, v_seed.name_gu, v_seed.name_en, v_seed.sku,
      0, 0, 0, v_seed.unit, v_seed.kg_box, 5.000, FALSE
    ) RETURNING id INTO v_prod_id;

    INSERT INTO public.inventory (product_id, business_id, available_qty)
    VALUES (v_prod_id, v_business_id, 0);
  END LOOP;

  RETURN v_business_id;
END;
$$;

-- ============================================================================
-- RPC 2: Atomic Invoice Creation (with Idempotency & Row-Locked Bill Number)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_invoice_atomic(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_business_id UUID := (p_payload->>'business_id')::UUID;
  v_idempotency_key UUID := (p_payload->>'idempotency_key')::UUID;
  v_existing_invoice public.invoices%ROWTYPE;
  v_settings public.business_settings%ROWTYPE;
  v_bill_number TEXT;
  v_invoice_id UUID;
  v_customer_id UUID := NULLIF(p_payload->>'customer_id', '')::UUID;
  v_grand_total NUMERIC(14,2) := (p_payload->>'grand_total')::NUMERIC(14,2);
  v_paid_amount NUMERIC(14,2) := (p_payload->>'paid_amount')::NUMERIC(14,2);
  v_due_amount NUMERIC(14,2);
  v_payment_status TEXT;
  v_item JSONB;
  v_inv_qty NUMERIC(14,3);
  v_deduct NUMERIC(14,3);
  v_new_qty NUMERIC(14,3);
  v_cust_balance NUMERIC(14,2);
BEGIN
  IF NOT public.is_business_member(v_business_id) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Idempotency check (prevents duplicate offline sync or double-click)
  SELECT * INTO v_existing_invoice FROM public.invoices WHERE idempotency_key = v_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('id', v_existing_invoice.id, 'bill_number', v_existing_invoice.bill_number, 'duplicate', TRUE);
  END IF;

  -- Lock business_settings row for sequential bill number generation
  SELECT * INTO v_settings FROM public.business_settings WHERE business_id = v_business_id FOR UPDATE;
  v_bill_number := v_settings.invoice_prefix || '-' || v_settings.financial_year || '-' || LPAD(v_settings.next_invoice_number::TEXT, 4, '0');

  UPDATE public.business_settings
  SET next_invoice_number = next_invoice_number + 1, updated_at = NOW()
  WHERE business_id = v_business_id;

  v_due_amount := GREATEST(0, v_grand_total - v_paid_amount);
  IF v_due_amount = 0 THEN
    v_payment_status := 'paid';
  ELSIF v_paid_amount > 0 THEN
    v_payment_status := 'partial';
  ELSE
    v_payment_status := 'unpaid';
  END IF;

  INSERT INTO public.invoices (
    business_id, bill_number, idempotency_key, customer_id,
    customer_name_snapshot, customer_mobile_snapshot, customer_address_snapshot,
    price_tier, subtotal, discount_amount, tax_amount, grand_total,
    paid_amount, due_amount, payment_method, payment_status,
    invoice_language, notes, created_by
  ) VALUES (
    v_business_id, v_bill_number, v_idempotency_key, v_customer_id,
    COALESCE(p_payload->>'customer_name', 'Walk-in Customer'),
    COALESCE(p_payload->>'customer_mobile', ''),
    COALESCE(p_payload->>'customer_address', ''),
    COALESCE(p_payload->>'price_tier', 'retail'),
    (p_payload->>'subtotal')::NUMERIC(14,2),
    COALESCE((p_payload->>'discount_amount')::NUMERIC(14,2), 0),
    COALESCE((p_payload->>'tax_amount')::NUMERIC(14,2), 0),
    v_grand_total,
    v_paid_amount,
    v_due_amount,
    p_payload->>'payment_method',
    v_payment_status,
    COALESCE(p_payload->>'invoice_language', 'gu'),
    COALESCE(p_payload->>'notes', ''),
    v_user_id
  ) RETURNING id INTO v_invoice_id;

  -- Process items & deduct inventory atomically
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'items')
  LOOP
    v_deduct := (v_item->>'base_qty_deducted')::NUMERIC(14,3);

    SELECT available_qty INTO v_inv_qty
    FROM public.inventory
    WHERE product_id = (v_item->>'product_id')::UUID AND business_id = v_business_id
    FOR UPDATE;

    IF v_inv_qty IS NULL OR v_inv_qty < v_deduct THEN
      RAISE EXCEPTION 'Insufficient stock for product %', v_item->>'product_name_en';
    END IF;

    v_new_qty := v_inv_qty - v_deduct;

    UPDATE public.inventory
    SET available_qty = v_new_qty, updated_at = NOW()
    WHERE product_id = (v_item->>'product_id')::UUID;

    INSERT INTO public.invoice_items (
      invoice_id, product_id, product_name_gu_snapshot, product_name_en_snapshot,
      unit, quantity, box_count, kg_weight, unit_price, discount_amount, line_total, base_qty_deducted
    ) VALUES (
      v_invoice_id,
      (v_item->>'product_id')::UUID,
      v_item->>'product_name_gu',
      v_item->>'product_name_en',
      v_item->>'unit',
      (v_item->>'quantity')::NUMERIC(12,3),
      COALESCE((v_item->>'box_count')::NUMERIC(12,3), 0),
      COALESCE((v_item->>'kg_weight')::NUMERIC(12,3), 0),
      (v_item->>'unit_price')::NUMERIC(12,2),
      COALESCE((v_item->>'discount_amount')::NUMERIC(12,2), 0),
      (v_item->>'line_total')::NUMERIC(14,2),
      v_deduct
    );

    INSERT INTO public.stock_movements (
      business_id, product_id, movement_type, qty_delta, unit,
      qty_in_base_unit, balance_after, reference_type, reference_id, reason, created_by
    ) VALUES (
      v_business_id,
      (v_item->>'product_id')::UUID,
      'sale',
      -v_deduct,
      v_item->>'unit',
      -v_deduct,
      v_new_qty,
      'invoice',
      v_invoice_id,
      'Bill ' || v_bill_number,
      v_user_id
    );
  END LOOP;

  -- Update customer balance & ledger if customer_id provided
  IF v_customer_id IS NOT NULL THEN
    SELECT outstanding_balance INTO v_cust_balance FROM public.customers WHERE id = v_customer_id FOR UPDATE;
    v_cust_balance := v_cust_balance + v_due_amount;

    UPDATE public.customers
    SET outstanding_balance = v_cust_balance,
        total_purchases = total_purchases + v_grand_total,
        updated_at = NOW()
    WHERE id = v_customer_id;

    INSERT INTO public.customer_ledger (business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note)
    VALUES (v_business_id, v_customer_id, 'invoice_debit', v_invoice_id, v_grand_total, 0, v_cust_balance + v_paid_amount, 'Bill ' || v_bill_number);

    IF v_paid_amount > 0 THEN
      INSERT INTO public.customer_ledger (business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note)
      VALUES (v_business_id, v_customer_id, 'payment_credit', v_invoice_id, 0, v_paid_amount, v_cust_balance, 'Payment on ' || v_bill_number);
    END IF;
  END IF;

  -- Record payment row if paid_amount > 0
  IF v_paid_amount > 0 THEN
    INSERT INTO public.payments (
      business_id, customer_id, invoice_id, idempotency_key,
      amount, payment_method, reference_note, is_verified, created_by
    ) VALUES (
      v_business_id, v_customer_id, v_invoice_id, gen_random_uuid(),
      v_paid_amount,
      CASE WHEN (p_payload->>'payment_method') IN ('cash', 'upi', 'bank_transfer') THEN p_payload->>'payment_method' ELSE 'cash' END,
      'Bill ' || v_bill_number,
      CASE WHEN (p_payload->>'payment_method') = 'cash' THEN TRUE ELSE FALSE END,
      v_user_id
    );
  END IF;

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, new_data)
  VALUES (v_business_id, v_user_id, 'invoice_created', 'invoice', v_invoice_id, jsonb_build_object('bill_number', v_bill_number, 'grand_total', v_grand_total));

  RETURN jsonb_build_object('id', v_invoice_id, 'bill_number', v_bill_number, 'duplicate', FALSE);
END;
$$;

-- ============================================================================
-- RPC 3: Cancel Invoice Atomically (Auditable Reversal, Never Deletes)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cancel_invoice_atomic(p_invoice_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_inv public.invoices%ROWTYPE;
  v_item RECORD;
  v_new_qty NUMERIC(14,3);
  v_cust_balance NUMERIC(14,2);
BEGIN
  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF NOT public.is_business_admin(v_inv.business_id) THEN RAISE EXCEPTION 'Admin permission required'; END IF;
  IF v_inv.status = 'cancelled' THEN RAISE EXCEPTION 'Invoice already cancelled'; END IF;

  UPDATE public.invoices
  SET status = 'cancelled', cancelled_reason = p_reason, cancelled_at = NOW(), cancelled_by = v_user_id
  WHERE id = p_invoice_id;

  FOR v_item IN SELECT * FROM public.invoice_items WHERE invoice_id = p_invoice_id
  LOOP
    UPDATE public.inventory
    SET available_qty = available_qty + v_item.base_qty_deducted, updated_at = NOW()
    WHERE product_id = v_item.product_id
    RETURNING available_qty INTO v_new_qty;

    INSERT INTO public.stock_movements (
      business_id, product_id, movement_type, qty_delta, unit,
      qty_in_base_unit, balance_after, reference_type, reference_id, reason, created_by
    ) VALUES (
      v_inv.business_id, v_item.product_id, 'sale_reversal', v_item.base_qty_deducted, v_item.unit,
      v_item.base_qty_deducted, v_new_qty, 'invoice_cancel', p_invoice_id, 'Cancelled ' || v_inv.bill_number || ': ' || p_reason, v_user_id
    );
  END LOOP;

  IF v_inv.customer_id IS NOT NULL THEN
    SELECT outstanding_balance INTO v_cust_balance FROM public.customers WHERE id = v_inv.customer_id FOR UPDATE;
    v_cust_balance := v_cust_balance - v_inv.due_amount;

    UPDATE public.customers
    SET outstanding_balance = v_cust_balance,
        total_purchases = GREATEST(0, total_purchases - v_inv.grand_total),
        updated_at = NOW()
    WHERE id = v_inv.customer_id;

    INSERT INTO public.customer_ledger (business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note)
    VALUES (v_inv.business_id, v_inv.customer_id, 'invoice_reversal', p_invoice_id, 0, v_inv.due_amount, v_cust_balance, 'Cancelled ' || v_inv.bill_number);
  END IF;

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, new_data)
  VALUES (v_inv.business_id, v_user_id, 'invoice_cancelled', 'invoice', p_invoice_id, jsonb_build_object('reason', p_reason));
END;
$$;

-- ============================================================================
-- RPC 4: Adjust Stock Atomically (Admin Only)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.adjust_stock_atomic(
  p_business_id UUID,
  p_product_id UUID,
  p_qty_delta NUMERIC(14,3),
  p_unit TEXT,
  p_reason TEXT
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_curr NUMERIC(14,3);
  v_next NUMERIC(14,3);
BEGIN
  IF NOT public.is_business_admin(p_business_id) THEN RAISE EXCEPTION 'Admin permission required'; END IF;

  SELECT available_qty INTO v_curr FROM public.inventory WHERE product_id = p_product_id AND business_id = p_business_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inventory record not found'; END IF;

  v_next := v_curr + p_qty_delta;
  IF v_next < 0 THEN RAISE EXCEPTION 'Negative stock not allowed'; END IF;

  UPDATE public.inventory SET available_qty = v_next, updated_at = NOW() WHERE product_id = p_product_id;

  INSERT INTO public.stock_movements (
    business_id, product_id, movement_type, qty_delta, unit,
    qty_in_base_unit, balance_after, reference_type, reason, created_by
  ) VALUES (
    p_business_id, p_product_id,
    CASE WHEN p_qty_delta >= 0 THEN 'adjustment_in' ELSE 'adjustment_out' END,
    p_qty_delta, p_unit, p_qty_delta, v_next, 'manual_adjustment', p_reason, v_user_id
  );

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (p_business_id, v_user_id, 'stock_adjusted', 'product', p_product_id, jsonb_build_object('qty', v_curr), jsonb_build_object('qty', v_next, 'reason', p_reason));

  RETURN v_next;
END;
$$;

-- ============================================================================
-- RPC 5: Record Customer Payment Atomically
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_customer_payment_atomic(
  p_business_id UUID,
  p_customer_id UUID,
  p_invoice_id UUID,
  p_amount NUMERIC(14,2),
  p_payment_method TEXT,
  p_note TEXT,
  p_idempotency_key UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_payment_id UUID;
  v_cust_balance NUMERIC(14,2);
  v_inv public.invoices%ROWTYPE;
  v_new_paid NUMERIC(14,2);
  v_new_due NUMERIC(14,2);
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT id INTO v_payment_id FROM public.payments WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN RETURN v_payment_id; END IF;

  INSERT INTO public.payments (
    business_id, customer_id, invoice_id, idempotency_key,
    amount, payment_method, reference_note, is_verified, created_by
  ) VALUES (
    p_business_id, p_customer_id, p_invoice_id, p_idempotency_key,
    p_amount, p_payment_method, p_note, (p_payment_method = 'cash'), v_user_id
  ) RETURNING id INTO v_payment_id;

  IF p_invoice_id IS NOT NULL THEN
    SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
    v_new_paid := LEAST(v_inv.grand_total, v_inv.paid_amount + p_amount);
    v_new_due := GREATEST(0, v_inv.grand_total - v_new_paid);
    UPDATE public.invoices
    SET paid_amount = v_new_paid,
        due_amount = v_new_due,
        payment_status = CASE WHEN v_new_due = 0 THEN 'paid' ELSE 'partial' END
    WHERE id = p_invoice_id;
  END IF;

  IF p_customer_id IS NOT NULL THEN
    SELECT outstanding_balance INTO v_cust_balance FROM public.customers WHERE id = p_customer_id FOR UPDATE;
    v_cust_balance := v_cust_balance - p_amount;
    UPDATE public.customers SET outstanding_balance = v_cust_balance, updated_at = NOW() WHERE id = p_customer_id;

    INSERT INTO public.customer_ledger (business_id, customer_id, entry_type, reference_id, debit, credit, balance_after, note)
    VALUES (p_business_id, p_customer_id, 'payment_credit', v_payment_id, 0, p_amount, v_cust_balance, p_note);
  END IF;

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, new_data)
  VALUES (p_business_id, v_user_id, 'payment_recorded', 'payment', v_payment_id, jsonb_build_object('amount', p_amount, 'method', p_payment_method));

  RETURN v_payment_id;
END;
$$;
