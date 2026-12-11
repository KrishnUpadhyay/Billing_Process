import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { convertToBaseUnit, formatDateIST, formatINR, roundMoney } from '@/lib/format';
import { apiRequest } from '@/lib/api';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import type { StockUnit } from '@/types/database';

interface PurchaseDraftItem {
  product_id: string;
  quantity: number;
  unit: StockUnit;
  unit_cost: number;
}

export function PurchasesPage() {
  const { t } = useTranslation();
  const { business, products, purchases, language, refreshAllData, addToast } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<PurchaseDraftItem[]>([]);
  const [busy, setBusy] = useState(false);

  const activeProducts = products.filter((p) => p.is_active);

  const openModal = () => {
    setSupplierName('');
    setSupplierBillNo('');
    setNotes('');
    setItems(
      activeProducts[0]
        ? [{ product_id: activeProducts[0].id, quantity: 1, unit: activeProducts[0].stock_unit, unit_cost: activeProducts[0].purchase_price }]
        : []
    );
    setModalOpen(true);
  };

  const totalAmount = roundMoney(items.reduce((s, it) => s + roundMoney(it.quantity * it.unit_cost), 0));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || items.length === 0) return;
    setBusy(true);
    try {
      const payloadItems = items.map((it) => {
        const prod = products.find((p) => p.id === it.product_id)!;
        const baseAdded = convertToBaseUnit(it.quantity, it.unit, prod.stock_unit, prod.kg_per_box);
        return {
          product_id: it.product_id,
          quantity: it.quantity,
          unit: it.unit,
          unit_cost: it.unit_cost,
          line_total: roundMoney(it.quantity * it.unit_cost),
          base_qty_added: baseAdded
        };
      });

      await apiRequest('/api/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplier_name: supplierName.trim(),
          supplier_bill_no: supplierBillNo.trim(),
          total_amount: totalAmount,
          notes: notes.trim(),
          items: payloadItems
        })
      });
      await refreshAllData();
      setModalOpen(false);
      addToast('success', 'Purchase recorded & stock updated');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to record purchase');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openModal}>
          <Plus className="h-4 w-4" />
          Record Purchase
        </Button>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">Date (IST)</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Bill No.</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {purchases.map((pur) => (
              <tr key={pur.id}>
                <td className="px-4 py-3 text-xs text-gray-500">{formatDateIST(pur.purchase_date)}</td>
                <td className="px-4 py-3 font-semibold">{pur.supplier_name}</td>
                <td className="px-4 py-3 text-xs">{pur.supplier_bill_no || '-'}</td>
                <td className="px-4 py-3 text-right font-bold">{formatINR(pur.total_amount)}</td>
                <td className="px-4 py-3 text-xs text-gray-500">{pur.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Stock Purchase" maxWidth="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Supplier Name" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} required />
            <Input label="Supplier Bill No." value={supplierBillNo} onChange={(e) => setSupplierBillNo(e.target.value)} />
          </div>

          <div className="space-y-2">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 items-end gap-2">
                <div className="col-span-5">
                  <Select
                    label={idx === 0 ? 'Product' : undefined}
                    value={it.product_id}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].product_id = e.target.value;
                      setItems(next);
                    }}
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {language === 'gu' ? p.name_gu : p.name_en}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2">
                  <Input
                    label={idx === 0 ? 'Qty' : undefined}
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={it.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].quantity = Number(e.target.value) || 0;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-2">
                  <Select
                    label={idx === 0 ? 'Unit' : undefined}
                    value={it.unit}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].unit = e.target.value as StockUnit;
                      setItems(next);
                    }}
                  >
                    <option value="kg">Kg</option>
                    <option value="box">Box</option>
                    <option value="gram">Gram</option>
                    <option value="packet">Packet</option>
                    <option value="piece">Piece</option>
                  </Select>
                </div>
                <div className="col-span-2">
                  <Input
                    label={idx === 0 ? 'Cost (₹)' : undefined}
                    type="number"
                    step="0.01"
                    min="0"
                    value={it.unit_cost}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].unit_cost = Number(e.target.value) || 0;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setItems(items.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                activeProducts[0] &&
                setItems([...items, { product_id: activeProducts[0].id, quantity: 1, unit: activeProducts[0].stock_unit, unit_cost: 0 }])
              }
            >
              + Add Item
            </Button>
          </div>

          <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex items-center justify-between border-t pt-3 font-bold">
            <span>Total Purchase:</span>
            <span className="text-maroon-800">{formatINR(totalAmount)}</span>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? t('common.loading') : t('common.save')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
