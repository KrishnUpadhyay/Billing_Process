import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IndianRupee } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatDateTimeIST, formatINR } from '@/lib/format';
import { Button, Card, Input, Modal, Select } from '@/components/ui';

export function CustomerLedgerPage() {
  const { t } = useTranslation();
  const { customers, customerLedger, queueOrExecutePayment, addToast } = useApp();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id ?? '');
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'bank_transfer'>('cash');
  const [payNote, setPayNote] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const ledgerRows = useMemo(
    () => customerLedger.filter((l) => l.customer_id === selectedCustomerId),
    [customerLedger, selectedCustomerId]
  );

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;

    setBusy(true);
    try {
      await queueOrExecutePayment({
        customer_id: selectedCustomer.id,
        invoice_id: null,
        amount: amt,
        payment_method: payMethod,
        note: payNote.trim() || 'Udhar payment received',
        idempotency_key: crypto.randomUUID()
      });
      setPayOpen(false);
      setPayAmount('');
      setPayNote('');
      addToast('success', 'Payment recorded in customer ledger');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-sm">
          <Select
            label="Select Customer"
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
          >
            <option value="">-- Choose Customer --</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.mobile ? `(${c.mobile})` : ''} — Due: {formatINR(c.outstanding_balance)}
              </option>
            ))}
          </Select>
        </div>

        {selectedCustomer && (
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-gray-500">Outstanding Udhar</div>
              <div className="text-xl font-bold text-red-700">
                {formatINR(selectedCustomer.outstanding_balance)}
              </div>
            </div>
            <Button onClick={() => setPayOpen(true)}>
              <IndianRupee className="h-4 w-4" />
              Receive Payment
            </Button>
          </div>
        )}
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950 dark:text-gray-400">
            <tr>
              <th className="px-4 py-3">Date &amp; Time (IST)</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Note</th>
              <th className="px-4 py-3 text-right">Debit (Bill)</th>
              <th className="px-4 py-3 text-right">Credit (Paid)</th>
              <th className="px-4 py-3 text-right">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {ledgerRows.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3 text-xs text-gray-500">{formatDateTimeIST(row.created_at)}</td>
                <td className="px-4 py-3 text-xs uppercase">{row.entry_type.replace('_', ' ')}</td>
                <td className="px-4 py-3 text-xs">{row.note}</td>
                <td className="px-4 py-3 text-right text-red-700">{row.debit > 0 ? formatINR(row.debit) : '-'}</td>
                <td className="px-4 py-3 text-right text-emerald-700">{row.credit > 0 ? formatINR(row.credit) : '-'}</td>
                <td className="px-4 py-3 text-right font-bold">{formatINR(row.balance_after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title={`Receive Payment: ${selectedCustomer?.name ?? ''}`}>
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            min="0.01"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            required
          />
          <Select label="Payment Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'cash' | 'upi' | 'bank_transfer')}>
            <option value="cash">{t('paymentMethods.cash')}</option>
            <option value="upi">{t('paymentMethods.upi')}</option>
            <option value="bank_transfer">{t('paymentMethods.bank_transfer')}</option>
          </Select>
          <Input label="Reference / Note" value={payNote} onChange={(e) => setPayNote(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? t('common.loading') : t('common.save')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
