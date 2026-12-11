import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { useApp } from '@/context/AppContext';
import { formatIndianNumber, formatINR, getISTDateKey } from '@/lib/format';
import { Button, Card } from '@/components/ui';

export function SalesReportsPage() {
  const { t } = useTranslation();
  const { invoices, products, customers, payments, purchases, language, addToast } = useApp();
  const reportRef = useRef<HTMLDivElement>(null);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filteredInvoices = useMemo(
    () =>
      invoices.filter((i) => {
        if (i.status !== 'completed') return false;
        const d = getISTDateKey(i.created_at);
        if (fromDate && d < fromDate) return false;
        if (toDate && d > toDate) return false;
        return true;
      }),
    [fromDate, invoices, toDate]
  );

  const summary = useMemo(() => {
    const totalSales = filteredInvoices.reduce((s, i) => s + Number(i.grand_total), 0);
    const retailSales = filteredInvoices
      .filter((i) => i.price_tier === 'retail')
      .reduce((s, i) => s + Number(i.grand_total), 0);
    const wholesaleSales = filteredInvoices
      .filter((i) => i.price_tier === 'wholesale')
      .reduce((s, i) => s + Number(i.grand_total), 0);

    const cashCollections = payments
      .filter((p) => p.payment_method === 'cash')
      .reduce((s, p) => s + Number(p.amount), 0);
    const upiCollections = payments
      .filter((p) => p.payment_method === 'upi')
      .reduce((s, p) => s + Number(p.amount), 0);
    const purchaseExpenses = purchases.reduce((s, p) => s + Number(p.total_amount), 0);

    const stockValuation = products
      .filter((p) => p.is_active)
      .reduce((s, p) => s + Number(p.available_qty) * Number(p.purchase_price), 0);

    const pendingUdhar = customers.reduce((s, c) => s + Math.max(0, Number(c.outstanding_balance)), 0);

    const costMap = new Map(products.map((p) => [p.id, Number(p.purchase_price)]));
    let estProfit = 0;
    for (const inv of filteredInvoices) {
      for (const it of inv.items ?? []) {
        const c = costMap.get(it.product_id) ?? 0;
        if (c > 0) estProfit += Number(it.line_total) - c * Number(it.base_qty_deducted);
      }
    }

    return {
      totalSales,
      retailSales,
      wholesaleSales,
      cashCollections,
      upiCollections,
      purchaseExpenses,
      stockValuation,
      pendingUdhar,
      estProfit
    };
  }, [customers, filteredInvoices, payments, products, purchases]);

  const productWise = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; total: number }>();
    for (const inv of filteredInvoices) {
      for (const it of inv.items ?? []) {
        const name = language === 'gu' ? it.product_name_gu_snapshot : it.product_name_en_snapshot;
        const curr = map.get(it.product_id) ?? { name, qty: 0, total: 0 };
        curr.qty += Number(it.quantity);
        curr.total += Number(it.line_total);
        map.set(it.product_id, curr);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredInvoices, language]);

  const exportCsv = () => {
    const rows = [
      ['Bill Number', 'Date (IST)', 'Customer', 'Tier', 'Grand Total', 'Paid', 'Due', 'Payment Method'],
      ...filteredInvoices.map((i) => [
        i.bill_number,
        getISTDateKey(i.created_at),
        `"${i.customer_name_snapshot.replace(/"/g, '""')}"`,
        i.price_tier,
        String(i.grand_total),
        String(i.paid_amount),
        String(i.due_amount),
        i.payment_method
      ])
    ];
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-report-${getISTDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'CSV report downloaded');
  };

  const exportPdf = async () => {
    if (!reportRef.current) return;
    const canvas = await html2canvas(reportRef.current, { scale: 2, backgroundColor: '#ffffff' });
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const w = pdf.internal.pageSize.getWidth();
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, w, (canvas.height * w) / canvas.width);
    pdf.save(`sales-report-${getISTDateKey()}.pdf`);
    addToast('success', 'PDF report downloaded');
  };

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs">
            <span className="block font-medium text-gray-500">From (IST)</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="mt-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-950"
            />
          </label>
          <label className="text-xs">
            <span className="block font-medium text-gray-500">To (IST)</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-950"
            />
          </label>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            {t('common.exportCsv')}
          </Button>
          <Button onClick={() => void exportPdf()}>
            <Download className="h-4 w-4" />
            {t('common.exportPdf')}
          </Button>
        </div>
      </Card>

      <div ref={reportRef} className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ['Total Sales', formatINR(summary.totalSales)],
            ['Retail Sales', formatINR(summary.retailSales)],
            ['Wholesale Sales', formatINR(summary.wholesaleSales)],
            ['Cash Collections', formatINR(summary.cashCollections)],
            ['UPI Collections', formatINR(summary.upiCollections)],
            ['Purchase Expenses', formatINR(summary.purchaseExpenses)],
            ['Stock Valuation', formatINR(summary.stockValuation)],
            ['Pending Udhar', formatINR(summary.pendingUdhar)],
            ['Est. Gross Profit', formatINR(summary.estProfit)]
          ].map(([label, val]) => (
            <Card key={label}>
              <div className="text-xs text-gray-500">{label}</div>
              <div className="mt-1 text-lg font-bold text-maroon-900 dark:text-cream-100">{val}</div>
            </Card>
          ))}
        </div>

        <Card className="overflow-x-auto p-0">
          <div className="border-b border-gray-100 px-4 py-3 font-semibold dark:border-gray-800">
            Product-wise Sales
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-cream-50 text-xs uppercase text-gray-600 dark:bg-gray-950">
              <tr>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5 text-right">Qty Sold</th>
                <th className="px-4 py-2.5 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {productWise.map((row, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-2.5 font-medium">{row.name}</td>
                  <td className="px-4 py-2.5 text-right">{formatIndianNumber(row.qty, 2)}</td>
                  <td className="px-4 py-2.5 text-right font-bold">{formatINR(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
