-- ============================================================================
-- Maa Meldi Gruh Udyog — Migration 003: Purchase & Product Atomic RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_purchase_atomic(p_payload JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_business_id UUID := (p_payload->>'business_id')::UUID;
  v_purchase_id UUID;
  v_item JSONB;
  v_new_qty NUMERIC(14,3);
  v_base_add NUMERIC(14,3);
BEGIN
  IF NOT public.is_business_admin(v_business_id) THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;

  INSERT INTO public.purchases (
    business_id, supplier_name, supplier_bill_no, purchase_date, total_amount, notes, created_by
  ) VALUES (
    v_business_id,
    p_payload->>'supplier_name',
    COALESCE(p_payload->>'supplier_bill_no', ''),
    COALESCE((p_payload->>'purchase_date')::TIMESTAMPTZ, NOW()),
    (p_payload->>'total_amount')::NUMERIC(14,2),
    COALESCE(p_payload->>'notes', ''),
    v_user_id
  ) RETURNING id INTO v_purchase_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'items')
  LOOP
    v_base_add := (v_item->>'base_qty_added')::NUMERIC(14,3);

    INSERT INTO public.purchase_items (
      purchase_id, product_id, quantity, unit, unit_cost, line_total
    ) VALUES (
      v_purchase_id,
      (v_item->>'product_id')::UUID,
      (v_item->>'quantity')::NUMERIC(12,3),
      v_item->>'unit',
      (v_item->>'unit_cost')::NUMERIC(12,2),
      (v_item->>'line_total')::NUMERIC(14,2)
    );

    UPDATE public.inventory
    SET available_qty = available_qty + v_base_add, updated_at = NOW()
    WHERE product_id = (v_item->>'product_id')::UUID AND business_id = v_business_id
    RETURNING available_qty INTO v_new_qty;

    INSERT INTO public.stock_movements (
      business_id, product_id, movement_type, qty_delta, unit,
      qty_in_base_unit, balance_after, reference_type, reference_id, reason, created_by
    ) VALUES (
      v_business_id,
      (v_item->>'product_id')::UUID,
      'purchase',
      v_base_add,
      v_item->>'unit',
      v_base_add,
      v_new_qty,
      'purchase',
      v_purchase_id,
      'Purchase from ' || (p_payload->>'supplier_name'),
      v_user_id
    );
  END LOOP;

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, new_data)
  VALUES (v_business_id, v_user_id, 'purchase_recorded', 'purchase', v_purchase_id, jsonb_build_object('supplier', p_payload->>'supplier_name', 'total', p_payload->>'total_amount'));

  RETURN v_purchase_id;
END;
$$;
