import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, Edit2, Plus, RotateCcw, Search } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatDateIST, formatIndianNumber, formatINR } from '@/lib/format';
import { apiRequest } from '@/lib/api';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import type { Product, StockUnit } from '@/types/database';

export function ProductsPage() {
  const { t } = useTranslation();
  const { business, userRole, products, categories, refreshAllData, addToast } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const [nameGu, setNameGu] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [retailPrice, setRetailPrice] = useState('0');
  const [wholesalePrice, setWholesalePrice] = useState('0');
  const [stockUnit, setStockUnit] = useState<StockUnit>('kg');
  const [kgPerBox, setKgPerBox] = useState('10');
  const [lowStockAlert, setLowStockAlert] = useState('5');
  const [needsVerification, setNeedsVerification] = useState(false);

  const filtered = useMemo(
    () =>
      products.filter((p) => {
        if (statusFilter === 'active' && !p.is_active) return false;
        if (statusFilter === 'archived' && p.is_active) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.name_gu.toLowerCase().includes(q) ||
          p.name_en.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
        );
      }),
    [products, search, statusFilter]
  );

  const openCreate = () => {
    setEditing(null);
    setNameGu('');
    setNameEn('');
    setSku(`MMG-${String(products.length + 1).padStart(3, '0')}`);
    setBarcode('');
    setCategoryId(categories[0]?.id ?? '');
    setPurchasePrice('0');
    setRetailPrice('0');
    setWholesalePrice('0');
    setStockUnit('kg');
    setKgPerBox('10');
    setLowStockAlert('5');
    setNeedsVerification(false);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setNameGu(p.name_gu);
    setNameEn(p.name_en);
    setSku(p.sku);
    setBarcode(p.barcode ?? '');
    setCategoryId(p.category_id ?? '');
    setPurchasePrice(String(p.purchase_price));
    setRetailPrice(String(p.retail_price));
    setWholesalePrice(String(p.wholesale_price));
    setStockUnit(p.stock_unit);
    setKgPerBox(String(p.kg_per_box));
    setLowStockAlert(String(p.low_stock_alert));
    setNeedsVerification(p.needs_verification);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    try {
      const payload = {
        category_id: categoryId || null,
        name_gu: nameGu.trim(),
        name_en: nameEn.trim(),
        sku: sku.trim(),
        barcode: barcode.trim() || null,
        purchase_price: Math.max(0, Number(purchasePrice) || 0),
        retail_price: Math.max(0, Number(retailPrice) || 0),
        wholesale_price: Math.max(0, Number(wholesalePrice) || 0),
        stock_unit: stockUnit,
        kg_per_box: Math.max(0.001, Number(kgPerBox) || 1),
        low_stock_alert: Math.max(0, Number(lowStockAlert) || 0),
        needs_verification: needsVerification
      };

      if (editing) {
        await apiRequest(`/api/products/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        addToast('success', 'Product updated');
      } else {
        await apiRequest('/api/products', { method: 'POST', body: JSON.stringify(payload) });
        addToast('success', 'Product added');
      }

      setModalOpen(false);
      await refreshAllData();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save product');
    }
  };

  const toggleArchive = async (p: Product) => {
    try {
      await apiRequest(`/api/products/${p.id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !p.is_active })
      });
      await refreshAllData();
      addToast('info', p.is_active ? 'Product archived (history preserved)' : 'Product restored');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Action failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('common.search')}
              className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-gray-700 dark:bg-gray-900"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'active' | 'archived' | 'all')}>
            <option value="active">{t('common.active')}</option>
            <option value="archived">{t('common.archived')}</option>
            <option value="all">{t('common.all')}</option>
          </Select>
        </div>

        {userRole === 'admin' && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        )}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-cream-50 text-xs uppercase text-gray-600 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Product (GU / EN)</th>
              <th className="px-4 py-3 text-right">Purchase</th>
              <th className="px-4 py-3 text-right">Retail</th>
              <th className="px-4 py-3 text-right">Wholesale</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3">Updated</th>
              {userRole === 'admin' && <th className="px-4 py-3 text-right">{t('common.actions')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-cream-50/50 dark:hover:bg-gray-800/40">
                <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-maroon-900 dark:text-cream-100">{p.name_gu}</div>
                  <div className="text-xs text-gray-500">{p.name_en}</div>
                  {p.needs_verification && <Badge tone="warning">Needs Verification</Badge>}
                </td>
                <td className="px-4 py-3 text-right">{formatINR(p.purchase_price)}</td>
                <td className="px-4 py-3 text-right font-medium">{formatINR(p.retail_price)}</td>
                <td className="px-4 py-3 text-right font-medium">{formatINR(p.wholesale_price)}</td>
                <td className="px-4 py-3 text-right">
                  <Badge tone={p.available_qty <= 0 ? 'danger' : p.available_qty <= p.low_stock_alert ? 'warning' : 'success'}>
                    {formatIndianNumber(p.available_qty)} {p.stock_unit}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">{formatDateIST(p.updated_at)}</td>
                {userRole === 'admin' && (
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(p)}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void toggleArchive(p)}>
                        {p.is_active ? <Archive className="h-4 w-4 text-amber-600" /> : <RotateCcw className="h-4 w-4 text-emerald-600" />}
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Product' : 'Add Product'} maxWidth="max-w-xl">
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Name (Gujarati)" value={nameGu} onChange={(e) => setNameGu(e.target.value)} required />
          <Input label="Name (English)" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
          <Input label="SKU / Code" value={sku} onChange={(e) => setSku(e.target.value)} required />
          <Input label="Barcode (Optional)" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          <Select label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name_gu} ({c.name_en})</option>
            ))}
          </Select>
          <Select label="Stock Unit" value={stockUnit} onChange={(e) => setStockUnit(e.target.value as StockUnit)}>
            <option value="kg">Kilogram (kg)</option>
            <option value="box">Box</option>
            <option value="gram">Gram</option>
            <option value="packet">Packet</option>
            <option value="piece">Piece</option>
          </Select>
          <Input label="Purchase Price (₹)" type="number" step="0.01" min="0" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
          <Input label="Retail Price (₹)" type="number" step="0.01" min="0" value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} />
          <Input label="Wholesale Price (₹)" type="number" step="0.01" min="0" value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} />
          <Input label="Kg per Box" type="number" step="0.001" min="0.001" value={kgPerBox} onChange={(e) => setKgPerBox(e.target.value)} />
          <Input label="Low Stock Alert Qty" type="number" step="0.001" min="0" value={lowStockAlert} onChange={(e) => setLowStockAlert(e.target.value)} />
          <label className="flex items-center gap-2 pt-5 text-xs">
            <input type="checkbox" checked={needsVerification} onChange={(e) => setNeedsVerification(e.target.checked)} />
            <span>Flag name for owner verification</span>
          </label>
          <div className="sm:col-span-2 mt-2">
            <Button type="submit" className="w-full">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
