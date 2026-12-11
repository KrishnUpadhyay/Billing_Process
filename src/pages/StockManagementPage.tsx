import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { convertToBaseUnit, formatDateTimeIST, formatIndianNumber } from '@/lib/format';
import { apiRequest } from '@/lib/api';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import type { Product, StockUnit } from '@/types/database';

export function StockManagementPage() {
  const { t } = useTranslation();
  const { business, userRole, products, stockMovements, language, refreshAllData, addToast } = useApp();

  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState<StockUnit>('kg');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const productMap = new Map(products.map((p) => [p.id, p]));

  const openAdjust = (p: Product, dir: 'in' | 'out') => {
    setAdjustProduct(p);
    setDirection(dir);
    setUnit(p.stock_unit);
    setQty('1');
    setReason('');
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !adjustProduct) return;
    setBusy(true);
    try {
      const baseQty = convertToBaseUnit(Number(qty) || 0, unit, adjustProduct.stock_unit, adjustProduct.kg_per_box);
      const delta = direction === 'in' ? baseQty : -baseQty;
      await apiRequest('/api/stock/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: adjustProduct.id,
          qty_delta: delta,
          unit: adjustProduct.stock_unit,
          reason: reason.trim() || (direction === 'in' ? 'Manual stock addition' : 'Manual stock reduction')
        })
      });
      await refreshAllData();
      setAdjustProduct(null);
      addToast('success', 'Stock updated');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Stock adjustment failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="overflow-x-auto p-0">
        <div className="border-b border-gray-100 px-4 py-3 dark:border-gray-800">
          <h3 className="font-semibold text-maroon-900 dark:text-cream-100">Current Inventory</h3>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3 text-right">Available</th>
              <th className="px-4 py-3 text-right">Kg / Box</th>
              <th className="px-4 py-3 text-right">Alert Level</th>
              {userRole === 'admin' && <th className="px-4 py-3 text-right">Adjust</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {products.filter((p) => p.is_active).map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold">{language === 'gu' ? p.name_gu : p.name_en}</div>
                  <div className="text-xs text-gray-500">{p.sku}</div>
                </td>
                <td className="px-4 py-3 text-right">
                  <Badge tone={p.available_qty <= 0 ? 'danger' : p.available_qty <= p.low_stock_alert ? 'warning' : 'success'}>
                    {formatIndianNumber(p.available_qty)} {p.stock_unit}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-right text-xs">{p.kg_per_box} kg</td>
                <td className="px-4 py-3 text-right text-xs">{p.low_stock_alert} {p.stock_unit}</td>
                {userRole === 'admin' && (
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => openAdjust(p, 'in')}>
                        <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                        Add
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openAdjust(p, 'out')}>
                        <ArrowDownCircle className="h-4 w-4 text-red-600" />
                        Reduce
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="overflow-x-auto p-0">
        <div className="border-b border-gray-100 px-4 py-3 dark:border-gray-800">
          <h3 className="font-semibold text-maroon-900 dark:text-cream-100">Stock Movement Ledger</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-cream-50 uppercase text-gray-600 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-4 py-2.5">Date &amp; Time (IST)</th>
              <th className="px-4 py-2.5">Product</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5 text-right">Change</th>
              <th className="px-4 py-2.5 text-right">Balance After</th>
              <th className="px-4 py-2.5">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {stockMovements.slice(0, 100).map((m) => {
              const prod = productMap.get(m.product_id);
              return (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 text-gray-500">{formatDateTimeIST(m.created_at)}</td>
                  <td className="px-4 py-2.5 font-medium">
                    {prod ? (language === 'gu' ? prod.name_gu : prod.name_en) : m.product_id}
                  </td>
                  <td className="px-4 py-2.5 uppercase">{m.movement_type.replace('_', ' ')}</td>
                  <td className={`px-4 py-2.5 text-right font-semibold ${m.qty_delta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {m.qty_delta >= 0 ? '+' : ''}{formatIndianNumber(m.qty_delta)} {m.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatIndianNumber(m.balance_after)}</td>
                  <td className="px-4 py-2.5 text-gray-600 dark:text-gray-400">{m.reason}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Modal
        open={Boolean(adjustProduct)}
        onClose={() => setAdjustProduct(null)}
        title={`${direction === 'in' ? 'Add Stock' : 'Reduce Stock'}: ${adjustProduct?.name_gu ?? ''}`}
      >
        <form onSubmit={handleAdjust} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity" type="number" step="0.001" min="0.001" value={qty} onChange={(e) => setQty(e.target.value)} required />
            <Select label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as StockUnit)}>
              <option value="kg">Kg</option>
              <option value="box">Box</option>
              <option value="gram">Gram</option>
              <option value="packet">Packet</option>
              <option value="piece">Piece</option>
            </Select>
          </div>
          <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., Fresh batch, Damaged, Opening stock" required />
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? t('common.loading') : t('common.confirm')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
