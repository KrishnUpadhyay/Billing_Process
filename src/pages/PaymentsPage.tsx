import React from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatDateTimeIST, formatINR } from '@/lib/format';
import { apiRequest } from '@/lib/api';
import { Badge, Button, Card } from '@/components/ui';

export function PaymentsPage() {
  const { payments, customers, userRole, refreshAllData, addToast } = useApp();
  const custMap = new Map(customers.map((c) => [c.id, c]));

  const verifyPayment = async (id: string) => {
    try {
      await apiRequest(`/api/payments/${id}/verify`, { method: 'PATCH' });
      await refreshAllData();
      addToast('success', 'Payment marked as verified');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Verification failed');
    }
  };

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950 dark:text-gray-400">
          <tr>
            <th className="px-4 py-3">Date &amp; Time (IST)</th>
            <th className="px-4 py-3">Customer</th>
            <th className="px-4 py-3">Method</th>
            <th className="px-4 py-3">Reference</th>
            <th className="px-4 py-3 text-right">Amount</th>
            <th className="px-4 py-3">Verification</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {payments.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-3 text-xs text-gray-500">{formatDateTimeIST(p.created_at)}</td>
              <td className="px-4 py-3 font-medium">
                {p.customer_id ? custMap.get(p.customer_id)?.name ?? 'Customer' : 'Walk-in'}
              </td>
              <td className="px-4 py-3 uppercase text-xs">{p.payment_method.replace('_', ' ')}</td>
              <td className="px-4 py-3 text-xs text-gray-500">{p.reference_note || '-'}</td>
              <td className="px-4 py-3 text-right font-bold text-emerald-700">{formatINR(p.amount)}</td>
              <td className="px-4 py-3">
                {p.is_verified ? (
                  <Badge tone="success">
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Verified
                  </Badge>
                ) : (
                  <div className="flex items-center gap-2">
                    <Badge tone="warning">
                      <Clock className="mr-1 h-3 w-3" /> Unverified
                    </Badge>
                    {userRole === 'admin' && (
                      <Button size="sm" variant="outline" onClick={() => void verifyPayment(p.id)}>
                        Verify
                      </Button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
