import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, Edit2, Plus, RotateCcw, Search } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatDateIST, formatINR } from '@/lib/format';
import { apiRequest } from '@/lib/api';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import type { Customer, PriceTier } from '@/types/database';

export function CustomersPage() {
  const { t } = useTranslation();
  const { business, customers, refreshAllData, addToast } = useApp();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [customerType, setCustomerType] = useState<PriceTier>('retail');
  const [gstNumber, setGstNumber] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.mobile && c.mobile.includes(q)) ||
        (c.address && c.address.toLowerCase().includes(q))
    );
  }, [customers, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setMobile('');
    setAddress('');
    setCustomerType('retail');
    setGstNumber('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setMobile(c.mobile || '');
    setAddress(c.address || '');
    setCustomerType(c.customer_type);
    setGstNumber(c.gst_number || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    try {
      const payload = {
        name: name.trim(),
        mobile: mobile.trim(),
        address: address.trim(),
        customer_type: customerType,
        gst_number: gstNumber.trim()
      };

      if (editing) {
        await apiRequest(`/api/customers/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        addToast('success', 'Customer updated');
      } else {
        await apiRequest('/api/customers', { method: 'POST', body: JSON.stringify(payload) });
        addToast('success', 'Customer registered');
      }
      setModalOpen(false);
      await refreshAllData();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save customer');
    }
  };

  const toggleArchive = async (c: Customer) => {
    try {
      await apiRequest(`/api/customers/${c.id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !c.is_active })
      });
      await refreshAllData();
      addToast('info', c.is_active ? 'Customer archived' : 'Customer restored');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update customer');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-gray-700 dark:bg-gray-900"
          />
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Customer
        </Button>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 text-right">Total Purchases</th>
              <th className="px-4 py-3 text-right">Outstanding Udhar</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3 text-right">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {filtered.map((c) => (
              <tr key={c.id} className={!c.is_active ? 'opacity-50' : ''}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-maroon-900 dark:text-cream-100">{c.name}</div>
                  {c.address && <div className="text-xs text-gray-500">{c.address}</div>}
                </td>
                <td className="px-4 py-3 text-xs">{c.mobile || '-'}</td>
                <td className="px-4 py-3">
                  <Badge tone={c.customer_type === 'wholesale' ? 'maroon' : 'neutral'}>
                    {c.customer_type}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-right">{formatINR(c.total_purchases)}</td>
                <td className="px-4 py-3 text-right font-bold text-red-700">
                  {formatINR(c.outstanding_balance)}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">{formatDateIST(c.created_at)}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void toggleArchive(c)}>
                      {c.is_active ? <Archive className="h-4 w-4 text-amber-600" /> : <RotateCcw className="h-4 w-4 text-emerald-600" />}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Customer' : 'Add Customer'}>
        <form onSubmit={handleSave} className="space-y-3">
          <Input label="Customer Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Mobile Number" value={mobile} onChange={(e) => setMobile(e.target.value)} />
          <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <Select label="Customer Type" value={customerType} onChange={(e) => setCustomerType(e.target.value as PriceTier)}>
            <option value="retail">Retail</option>
            <option value="wholesale">Wholesale</option>
          </Select>
          <Input label="GST Number (Optional)" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} />
          <Button type="submit" className="w-full">{t('common.save')}</Button>
        </form>
      </Modal>
    </div>
  );
}
