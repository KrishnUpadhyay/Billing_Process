import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, Printer, Search } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatDateTimeIST, formatINR, getISTDateKey } from '@/lib/format';
import { apiRequest } from '@/lib/api';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { InvoiceModal } from '@/components/InvoiceModal';
import type { Invoice } from '@/types/database';

export function InvoiceHistoryPage() {
  const { t } = useTranslation();
  const { invoices, userRole, refreshAllData, addToast } = useApp();

  const [search, setSearch] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [invoiceStatus, setInvoiceStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);

  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (paymentStatus !== 'all' && inv.payment_status !== paymentStatus) return false;
      if (invoiceStatus !== 'all' && inv.status !== invoiceStatus) return false;
      const d = getISTDateKey(inv.created_at);
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      if (!q) return true;
      return (
        inv.bill_number.toLowerCase().includes(q) ||
        inv.customer_name_snapshot.toLowerCase().includes(q) ||
        (inv.customer_mobile_snapshot && inv.customer_mobile_snapshot.includes(q))
      );
    });
  }, [fromDate, invoiceStatus, invoices, paymentStatus, search, toDate]);

  const handleCancelInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/invoices/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason.trim() || 'Cancelled by admin' })
      });
      await refreshAllData();
      setCancelTarget(null);
      setCancelReason('');
      addToast('info', 'Invoice cancelled and stock/ledger reversed');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to cancel invoice');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Bill No., Customer, Mobile..."
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-gray-700 dark:bg-gray-950"
          />
        </div>
        <Select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
          <option value="all">All Payment Status</option>
          <option value="paid">Paid</option>
          <option value="partial">Partial</option>
          <option value="unpaid">Unpaid</option>
        </Select>
        <Select value={invoiceStatus} onChange={(e) => setInvoiceStatus(e.target.value)}>
          <option value="all">All Invoices</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </Select>
        <div className="flex gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs dark:border-gray-700 dark:bg-gray-950"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs dark:border-gray-700 dark:bg-gray-950"
          />
        </div>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">Bill No.</th>
              <th className="px-4 py-3">Date (IST)</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {filtered.map((inv) => (
              <tr key={inv.id}>
                <td className="px-4 py-3 font-bold text-maroon-900 dark:text-cream-100">
                  {inv.bill_number}
                  {inv.pending_sync && <Badge tone="warning">Pending Sync</Badge>}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">{formatDateTimeIST(inv.created_at)}</td>
                <td className="px-4 py-3">
                  <div>{inv.customer_name_snapshot}</div>
                  <div className="text-xs text-gray-500">{inv.customer_mobile_snapshot}</div>
                </td>
                <td className="px-4 py-3 text-right font-semibold">{formatINR(inv.grand_total)}</td>
                <td className="px-4 py-3 text-right">{formatINR(inv.paid_amount)}</td>
                <td className="px-4 py-3">
                  <Badge tone={inv.status === 'cancelled' ? 'danger' : inv.payment_status === 'paid' ? 'success' : 'warning'}>
                    {inv.status === 'cancelled' ? 'Cancelled' : t(`paymentStatus.${inv.payment_status}`)}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => setActiveInvoice(inv)}>
                      <Printer className="h-4 w-4" />
                      {t('invoice.reprint')}
                    </Button>
                    {userRole === 'admin' && inv.status === 'completed' && !inv.pending_sync && (
                      <Button size="sm" variant="ghost" onClick={() => setCancelTarget(inv)}>
                        <Ban className="h-4 w-4 text-red-600" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <InvoiceModal invoice={activeInvoice} onClose={() => setActiveInvoice(null)} />

      <Modal open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title={`Cancel ${cancelTarget?.bill_number ?? ''}`}>
        <form onSubmit={handleCancelInvoice} className="space-y-3">
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Cancelling an invoice preserves its record permanently and creates an auditable stock &amp; customer ledger reversal.
          </p>
          <Input
            label="Cancellation Reason"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            required
          />
          <Button type="submit" variant="danger" className="w-full" disabled={cancelling}>
            {cancelling ? t('common.loading') : 'Confirm Cancellation'}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
