import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Eye,
  Minus,
  Plus,
  Printer,
  Save,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  calcBoxAndKg,
  calcLineTotal,
  convertToBaseUnit,
  formatIndianNumber,
  formatINR,
  roundMoney
} from '@/lib/format';
import { apiRequest } from '@/lib/api';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { InvoiceModal } from '@/components/InvoiceModal';
import type {
  Customer,
  Invoice,
  Language,
  PaymentMethod,
  PriceTier,
  Product,
  StockUnit
} from '@/types/database';

interface CartLine {
  product: Product;
  unit: StockUnit;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
}

export function NewBillPage() {
  const { t } = useTranslation();
  const {
    business,
    settings,
    userRole,
    products,
    customers,
    language,
    queueOrExecuteInvoice,
    refreshAllData,
    addToast
  } = useApp();

  const [search, setSearch] = useState('');
  const [priceTier, setPriceTier] = useState<PriceTier>('retail');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [billDiscount, setBillDiscount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [invoiceLang, setInvoiceLang] = useState<Language>(settings?.default_invoice_language ?? 'gu');
  const [saving, setSaving] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  // Quick Add Customer Modal
  const [newCustOpen, setNewCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustType, setNewCustType] = useState<PriceTier>('retail');

  const activeProducts = useMemo(
    () =>
      products.filter((p) => {
        if (!p.is_active) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.name_gu.toLowerCase().includes(q) ||
          p.name_en.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
        );
      }),
    [products, search]
  );

  const matchedCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers.filter(
      (c) =>
        c.is_active &&
        (!q || c.name.toLowerCase().includes(q) || (c.mobile && c.mobile.includes(q)))
    );
  }, [customers, customerSearch]);

  const selectedCustomer: Customer | undefined = customers.find((c) => c.id === selectedCustomerId);

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const cust = customers.find((c) => c.id === custId);
    if (cust) {
      setPriceTier(cust.customer_type);
      // Update prices of existing cart items if tier changed
      setCart((prev) =>
        prev.map((line) => ({
          ...line,
          unitPrice: cust.customer_type === 'wholesale' ? line.product.wholesale_price : line.product.retail_price
        }))
      );
    }
  };

  const addToCart = (product: Product) => {
    if (product.available_qty <= 0) {
      addToast('warning', t('pos.insufficientStock', { name: product.name_gu, qty: 0 }));
      return;
    }
    const defaultPrice = priceTier === 'wholesale' ? product.wholesale_price : product.retail_price;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          product,
          unit: product.stock_unit,
          quantity: 1,
          unitPrice: defaultPrice,
          discountAmount: 0
        }
      ];
    });
  };

  const updateCartLine = (index: number, patch: Partial<CartLine>) => {
    setCart((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const removeCartLine = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const totals = useMemo(() => {
    const subtotal = roundMoney(
      cart.reduce((sum, l) => sum + calcLineTotal(l.quantity, l.unitPrice, l.discountAmount), 0)
    );
    const afterDiscount = Math.max(0, roundMoney(subtotal - billDiscount));
    const taxRate = settings?.tax_enabled ? Number(settings.default_tax_rate) : 0;
    const taxAmount = roundMoney((afterDiscount * taxRate) / 100);
    const grandTotal = roundMoney(afterDiscount + taxAmount);

    let paid = grandTotal;
    if (paymentMethod === 'credit') {
      paid = 0;
    } else if (paidAmountInput !== '') {
      paid = Math.min(grandTotal, Math.max(0, roundMoney(Number(paidAmountInput) || 0)));
    }
    const due = Math.max(0, roundMoney(grandTotal - paid));
    return { subtotal, taxAmount, grandTotal, paid, due };
  }, [billDiscount, cart, paidAmountInput, paymentMethod, settings]);

  const buildInvoiceObject = (billNumber: string, idempotencyKey: string): Invoice => ({
    id: crypto.randomUUID(),
    business_id: business?.id ?? '',
    bill_number: billNumber,
    idempotency_key: idempotencyKey,
    customer_id: selectedCustomer?.id ?? null,
    customer_name_snapshot: selectedCustomer?.name ?? t('pos.walkIn'),
    customer_mobile_snapshot: selectedCustomer?.mobile ?? '',
    customer_address_snapshot: selectedCustomer?.address ?? '',
    price_tier: priceTier,
    subtotal: totals.subtotal,
    discount_amount: billDiscount,
    tax_amount: totals.taxAmount,
    grand_total: totals.grandTotal,
    paid_amount: totals.paid,
    due_amount: totals.due,
    payment_method: paymentMethod,
    payment_status: totals.due === 0 ? 'paid' : totals.paid > 0 ? 'partial' : 'unpaid',
    status: 'completed',
    invoice_language: invoiceLang,
    notes,
    created_at: new Date().toISOString(),
    items: cart.map((line) => {
      const { boxCount, kgWeight } = calcBoxAndKg(line.quantity, line.unit, line.product.kg_per_box);
      const baseDeducted = convertToBaseUnit(
        line.quantity,
        line.unit,
        line.product.stock_unit,
        line.product.kg_per_box
      );
      return {
        id: crypto.randomUUID(),
        invoice_id: '',
        product_id: line.product.id,
        product_name_gu_snapshot: line.product.name_gu,
        product_name_en_snapshot: line.product.name_en,
        unit: line.unit,
        quantity: line.quantity,
        box_count: boxCount,
        kg_weight: kgWeight,
        unit_price: line.unitPrice,
        discount_amount: line.discountAmount,
        line_total: calcLineTotal(line.quantity, line.unitPrice, line.discountAmount),
        base_qty_deducted: baseDeducted
      };
    })
  });

  const handleSaveBill = async (openPrintAfter: boolean) => {
    if (!business || cart.length === 0) return;

    // Validate stock before submitting
    for (const line of cart) {
      const baseDeduct = convertToBaseUnit(
        line.quantity,
        line.unit,
        line.product.stock_unit,
        line.product.kg_per_box
      );
      if (baseDeduct > line.product.available_qty) {
        addToast(
          'error',
          t('pos.insufficientStock', {
            name: language === 'gu' ? line.product.name_gu : line.product.name_en,
            qty: line.product.available_qty
          })
        );
        return;
      }
    }

    setSaving(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      const tempBillNo = `${settings?.invoice_prefix ?? 'MMG'}-OFFLINE-${Date.now().toString().slice(-4)}`;
      const draftInv = buildInvoiceObject(tempBillNo, idempotencyKey);

      const payload = {
        business_id: business.id,
        idempotency_key: idempotencyKey,
        customer_id: selectedCustomer?.id ?? null,
        customer_name: draftInv.customer_name_snapshot,
        customer_mobile: draftInv.customer_mobile_snapshot,
        customer_address: draftInv.customer_address_snapshot,
        price_tier: priceTier,
        subtotal: draftInv.subtotal,
        discount_amount: draftInv.discount_amount,
        tax_amount: draftInv.tax_amount,
        grand_total: draftInv.grand_total,
        paid_amount: draftInv.paid_amount,
        payment_method: paymentMethod,
        invoice_language: invoiceLang,
        notes,
        items: (draftInv.items ?? []).map((it) => ({
          product_id: it.product_id,
          product_name_gu: it.product_name_gu_snapshot,
          product_name_en: it.product_name_en_snapshot,
          unit: it.unit,
          quantity: it.quantity,
          box_count: it.box_count,
          kg_weight: it.kg_weight,
          unit_price: it.unit_price,
          discount_amount: it.discount_amount,
          line_total: it.line_total,
          base_qty_deducted: it.base_qty_deducted
        }))
      };

      const res = await queueOrExecuteInvoice(payload, draftInv);
      addToast('success', t('pos.billSaved', { billNumber: res.billNumber }));

      const finalInv: Invoice = {
        ...draftInv,
        bill_number: res.billNumber,
        pending_sync: res.offline
      };

      setCart([]);
      setBillDiscount(0);
      setPaidAmountInput('');
      setNotes('');
      setMobileCartOpen(false);

      if (openPrintAfter) {
        setPreviewInvoice(finalInv);
      }
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save bill');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    try {
      const existing = customers.find((c) => newCustMobile && c.mobile === newCustMobile.trim());
      if (existing) {
        handleSelectCustomer(existing.id);
        setNewCustOpen(false);
        addToast('info', `Existing customer suggested & selected: ${existing.name}`);
        return;
      }

      const data = await apiRequest<Customer>('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: newCustName.trim(),
          mobile: newCustMobile.trim(),
          address: newCustAddress.trim(),
          customer_type: newCustType
        })
      });
      await refreshAllData();
      handleSelectCustomer(data.id);
      setNewCustOpen(false);
      setNewCustName('');
      setNewCustMobile('');
      setNewCustAddress('');
      addToast('success', 'Customer registered');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to add customer');
    }
  };

  const cartPanel = (
    <Card className="flex h-full flex-col justify-between space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2 dark:border-gray-800">
          <h3 className="font-semibold text-maroon-900 dark:text-cream-100">
            {t('pos.cart')} ({cart.length})
          </h3>
          <div className="flex gap-1 rounded-lg bg-cream-100 p-0.5 text-xs dark:bg-gray-800">
            {(['retail', 'wholesale'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setPriceTier(tier);
                  setCart((prev) =>
                    prev.map((l) => ({
                      ...l,
                      unitPrice: tier === 'wholesale' ? l.product.wholesale_price : l.product.retail_price
                    }))
                  );
                }}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  priceTier === tier ? 'bg-maroon-800 text-white' : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                {t(`pos.${tier}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Customer Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Input
              placeholder={t('pos.selectCustomer')}
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              className="text-xs"
            />
            <Button size="sm" variant="outline" onClick={() => setNewCustOpen(true)}>
              <UserPlus className="h-4 w-4" />
            </Button>
          </div>
          <Select value={selectedCustomerId} onChange={(e) => handleSelectCustomer(e.target.value)}>
            <option value="">{t('pos.walkIn')}</option>
            {matchedCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.mobile ? `(${c.mobile})` : ''} — {c.customer_type.toUpperCase()}
              </option>
            ))}
          </Select>
        </div>

        {/* Cart Items */}
        {cart.length === 0 ? (
          <p className="py-8 text-center text-xs text-gray-500">{t('pos.emptyCart')}</p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {cart.map((line, idx) => (
              <div
                key={line.product.id}
                className="rounded-lg border border-gray-200 p-2.5 text-xs dark:border-gray-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">
                      {language === 'gu' ? line.product.name_gu : line.product.name_en}
                    </div>
                    <div className="text-[11px] text-gray-500">
                      Stock: {formatIndianNumber(line.product.available_qty)} {line.product.stock_unit}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCartLine(idx)}
                    className="text-red-500 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  <div className="flex items-center rounded border border-gray-300 dark:border-gray-700">
                    <button
                      type="button"
                      onClick={() =>
                        updateCartLine(idx, { quantity: Math.max(0.25, line.quantity - 1) })
                      }
                      className="px-1.5 py-1"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      value={line.quantity}
                      onChange={(e) => updateCartLine(idx, { quantity: Number(e.target.value) || 0 })}
                      className="w-full bg-transparent text-center text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => updateCartLine(idx, { quantity: line.quantity + 1 })}
                      className="px-1.5 py-1"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <select
                    value={line.unit}
                    onChange={(e) => updateCartLine(idx, { unit: e.target.value as StockUnit })}
                    className="rounded border border-gray-300 bg-white px-1.5 py-1 text-xs dark:border-gray-700 dark:bg-gray-950"
                  >
                    {(['box', 'kg', 'gram', 'packet', 'piece'] as const).map((u) => (
                      <option key={u} value={u}>
                        {t(`units.${u}`)}
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    step="0.01"
                    value={line.unitPrice}
                    disabled={userRole !== 'admin'}
                    onChange={(e) => updateCartLine(idx, { unitPrice: Number(e.target.value) || 0 })}
                    className="rounded border border-gray-300 bg-white px-2 py-1 text-right text-xs disabled:bg-gray-100 dark:border-gray-700 dark:bg-gray-950"
                    title={userRole !== 'admin' ? t('common.adminOnly') : t('pos.rate')}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold">
                  <span>
                    {t('pos.rate')}: {formatINR(line.unitPrice)}
                  </span>
                  <span className="text-maroon-800 dark:text-cream-100">
                    {formatINR(calcLineTotal(line.quantity, line.unitPrice, line.discountAmount))}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Billing Summary */}
      <div className="space-y-3 border-t border-gray-200 pt-3 dark:border-gray-800">
        <div className="grid grid-cols-2 gap-2">
          <Input
            label={t('pos.billDiscount')}
            type="number"
            min="0"
            value={billDiscount}
            onChange={(e) => setBillDiscount(Number(e.target.value) || 0)}
          />
          <Select
            label={t('pos.invoiceLang')}
            value={invoiceLang}
            onChange={(e) => setInvoiceLang(e.target.value as Language)}
          >
            <option value="gu">ગુજરાતી</option>
            <option value="en">English</option>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Select
            label={t('invoice.paymentMethod')}
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
          >
            <option value="cash">{t('paymentMethods.cash')}</option>
            <option value="upi">{t('paymentMethods.upi')}</option>
            <option value="bank_transfer">{t('paymentMethods.bank_transfer')}</option>
            <option value="credit">{t('paymentMethods.credit')}</option>
            <option value="mixed">{t('paymentMethods.mixed')}</option>
          </Select>

          <Input
            label={t('pos.paidAmount')}
            type="number"
            min="0"
            placeholder={String(totals.grandTotal)}
            value={paymentMethod === 'credit' ? '0' : paidAmountInput}
            disabled={paymentMethod === 'credit'}
            onChange={(e) => setPaidAmountInput(e.target.value)}
          />
        </div>

        {paymentMethod === 'upi' && (
          <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{t('pos.upiNotice')}</span>
          </div>
        )}

        <Input label={t('pos.notes')} value={notes} onChange={(e) => setNotes(e.target.value)} />

        <div className="space-y-1 rounded-xl bg-cream-100 p-3 text-sm dark:bg-gray-800">
          <div className="flex justify-between text-xs">
            <span>{t('pos.subtotal')}</span>
            <span>{formatINR(totals.subtotal)}</span>
          </div>
          {totals.taxAmount > 0 && (
            <div className="flex justify-between text-xs">
              <span>{t('pos.tax')}</span>
              <span>{formatINR(totals.taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-maroon-900 dark:text-cream-100">
            <span>{t('pos.grandTotal')}</span>
            <span>{formatINR(totals.grandTotal)}</span>
          </div>
          {totals.due > 0 && (
            <div className="flex justify-between text-xs font-semibold text-red-600">
              <span>{t('pos.dueAmount')}</span>
              <span>{formatINR(totals.due)}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="outline"
            disabled={cart.length === 0}
            onClick={() => setPreviewInvoice(buildInvoiceObject('PREVIEW', 'preview'))}
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">{t('pos.preview')}</span>
          </Button>
          <Button
            variant="secondary"
            disabled={cart.length === 0 || saving}
            onClick={() => void handleSaveBill(false)}
          >
            <Save className="h-4 w-4" />
            {t('pos.saveBill')}
          </Button>
          <Button
            variant="primary"
            disabled={cart.length === 0 || saving}
            onClick={() => void handleSaveBill(true)}
          >
            <Printer className="h-4 w-4" />
            {t('pos.saveAndPrint')}
          </Button>
        </div>
      </div>
    </Card>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Product Catalogue */}
      <div className="space-y-4 lg:col-span-7">
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('pos.searchProducts')}
            className="w-full rounded-xl border border-maroon-200 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-maroon-800 focus:outline-none dark:border-gray-700 dark:bg-gray-900"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {activeProducts.map((p) => {
            const price = priceTier === 'wholesale' ? p.wholesale_price : p.retail_price;
            const out = p.available_qty <= 0;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => addToCart(p)}
                disabled={out}
                className="flex flex-col justify-between rounded-xl border border-maroon-100 bg-white p-3.5 text-left shadow-sm transition hover:border-maroon-800 hover:shadow-md disabled:opacity-50 dark:border-gray-800 dark:bg-gray-900"
              >
                <div>
                  <div className="text-sm font-bold text-maroon-900 dark:text-cream-100">{p.name_gu}</div>
                  <div className="text-xs text-gray-500">{p.name_en}</div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {formatINR(price)}
                  </span>
                  <Badge tone={out ? 'danger' : p.available_qty <= p.low_stock_alert ? 'warning' : 'success'}>
                    {formatIndianNumber(p.available_qty)} {p.stock_unit}
                  </Badge>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Desktop Cart */}
      <div className="hidden lg:col-span-5 lg:block">{cartPanel}</div>

      {/* Mobile Floating Cart Button */}
      <button
        type="button"
        onClick={() => setMobileCartOpen(true)}
        className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-full bg-maroon-800 px-5 py-3 text-sm font-bold text-white shadow-xl lg:hidden"
      >
        <ShoppingCart className="h-5 w-5" />
        <span>
          {cart.length} • {formatINR(totals.grandTotal)}
        </span>
      </button>

      {/* Mobile Cart Modal */}
      <Modal open={mobileCartOpen} onClose={() => setMobileCartOpen(false)} title={t('pos.cart')} maxWidth="max-w-xl">
        {cartPanel}
      </Modal>

      {/* Quick Add Customer Modal */}
      <Modal open={newCustOpen} onClose={() => setNewCustOpen(false)} title={t('pos.quickAddCustomer')}>
        <form onSubmit={handleQuickAddCustomer} className="space-y-3">
          <Input label="Customer Name" value={newCustName} onChange={(e) => setNewCustName(e.target.value)} required />
          <Input label="Mobile Number" value={newCustMobile} onChange={(e) => setNewCustMobile(e.target.value)} />
          <Input label="Address" value={newCustAddress} onChange={(e) => setNewCustAddress(e.target.value)} />
          <Select label="Customer Type" value={newCustType} onChange={(e) => setNewCustType(e.target.value as PriceTier)}>
            <option value="retail">Retail</option>
            <option value="wholesale">Wholesale</option>
          </Select>
          <Button type="submit" className="w-full">{t('common.save')}</Button>
        </form>
      </Modal>

      {/* Invoice Preview / Print Modal */}
      <InvoiceModal invoice={previewInvoice} onClose={() => setPreviewInvoice(null)} />
    </div>
  );
}
