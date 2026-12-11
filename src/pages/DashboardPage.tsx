import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  IndianRupee,
  PackageX,
  PlusCircle,
  Receipt,
  TrendingUp,
  Users,
  Wallet
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useApp } from '@/context/AppContext';
import { formatDateTimeIST, formatIndianNumber, formatINR, getISTDateKey } from '@/lib/format';
import { Badge, Button, Card } from '@/components/ui';
import type { PageId } from '@/components/AppShell';

export function DashboardPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { t } = useTranslation();
  const { invoices, products, customers, payments, language } = useApp();
  const [chartRange, setChartRange] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('daily');

  const activeInvoices = useMemo(() => invoices.filter((i) => i.status === 'completed'), [invoices]);
  const todayKey = getISTDateKey(new Date());
  const monthPrefix = todayKey.slice(0, 7);

  const stats = useMemo(() => {
    const todayInvoices = activeInvoices.filter((i) => getISTDateKey(i.created_at) === todayKey);
    const monthInvoices = activeInvoices.filter((i) => getISTDateKey(i.created_at).startsWith(monthPrefix));

    const todaySales = todayInvoices.reduce((s, i) => s + Number(i.grand_total), 0);
    const monthlySales = monthInvoices.reduce((s, i) => s + Number(i.grand_total), 0);

    const activeProducts = products.filter((p) => p.is_active);
    const availableStock = activeProducts.reduce((s, p) => s + Number(p.available_qty), 0);
    const lowStockCount = activeProducts.filter(
      (p) => p.available_qty > 0 && p.available_qty <= p.low_stock_alert
    ).length;
    const outOfStockCount = activeProducts.filter((p) => p.available_qty <= 0).length;

    const pendingPayments = customers.reduce((s, c) => s + Math.max(0, Number(c.outstanding_balance)), 0);
    const totalReceived = payments.reduce((s, p) => s + Number(p.amount), 0);

    // Estimated gross profit where purchase_price > 0
    const productCostMap = new Map(products.map((p) => [p.id, Number(p.purchase_price)]));
    let estProfit = 0;
    for (const inv of activeInvoices) {
      for (const item of inv.items ?? []) {
        const cost = productCostMap.get(item.product_id) ?? 0;
        if (cost > 0) {
          estProfit += Number(item.line_total) - cost * Number(item.base_qty_deducted);
        }
      }
    }

    return {
      todaySales,
      todayBills: todayInvoices.length,
      monthlySales,
      totalCustomers: customers.filter((c) => c.is_active).length,
      totalProducts: activeProducts.length,
      availableStock,
      lowStockCount,
      outOfStockCount,
      pendingPayments,
      totalReceived,
      estProfit
    };
  }, [activeInvoices, customers, monthPrefix, payments, products, todayKey]);

  const chartData = useMemo(() => {
    const buckets = new Map<string, number>();
    for (const inv of activeInvoices) {
      const key = getISTDateKey(inv.created_at);
      let label = key;
      if (chartRange === 'monthly') label = key.slice(0, 7);
      else if (chartRange === 'yearly') label = key.slice(0, 4);
      else if (chartRange === 'weekly') {
        const d = new Date(key);
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        label = weekStart.toISOString().slice(0, 10);
      }
      buckets.set(label, (buckets.get(label) ?? 0) + Number(inv.grand_total));
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([name, sales]) => ({ name, sales: Math.round(sales) }));
  }, [activeInvoices, chartRange]);

  const bestSelling = useMemo(() => {
    const map = new Map<string, { nameGu: string; nameEn: string; qty: number; revenue: number }>();
    for (const inv of activeInvoices) {
      for (const it of inv.items ?? []) {
        const curr = map.get(it.product_id) ?? {
          nameGu: it.product_name_gu_snapshot,
          nameEn: it.product_name_en_snapshot,
          qty: 0,
          revenue: 0
        };
        curr.qty += Number(it.quantity);
        curr.revenue += Number(it.line_total);
        map.set(it.product_id, curr);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [activeInvoices]);

  const kpis = [
    { label: t('dashboard.todaySales'), value: formatINR(stats.todaySales), icon: IndianRupee, tone: 'text-emerald-700' },
    { label: t('dashboard.todayBills'), value: String(stats.todayBills), icon: Receipt, tone: 'text-maroon-800' },
    { label: t('dashboard.monthlySales'), value: formatINR(stats.monthlySales), icon: TrendingUp, tone: 'text-maroon-800' },
    { label: t('dashboard.totalCustomers'), value: String(stats.totalCustomers), icon: Users, tone: 'text-blue-700' },
    { label: t('dashboard.totalProducts'), value: String(stats.totalProducts), icon: Boxes, tone: 'text-gray-700' },
    { label: t('dashboard.availableStock'), value: formatIndianNumber(stats.availableStock, 2), icon: Boxes, tone: 'text-emerald-700' },
    { label: t('dashboard.lowStock'), value: String(stats.lowStockCount), icon: AlertTriangle, tone: 'text-amber-600' },
    { label: t('dashboard.outOfStock'), value: String(stats.outOfStockCount), icon: PackageX, tone: 'text-red-600' },
    { label: t('dashboard.pendingPayments'), value: formatINR(stats.pendingPayments), icon: Wallet, tone: 'text-red-700' },
    { label: t('dashboard.totalReceived'), value: formatINR(stats.totalReceived), icon: IndianRupee, tone: 'text-emerald-700' },
    { label: t('dashboard.estimatedProfit'), value: formatINR(stats.estProfit), icon: ArrowUpRight, tone: 'text-emerald-700' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-maroon-900 dark:text-cream-100">{t('dashboard.title')}</h2>
          <p className="text-xs text-gray-500">IST (Asia/Kolkata) • {t('app.nameGu')}</p>
        </div>
        <Button size="lg" onClick={() => onNavigate('new-bill')} className="shadow-md">
          <PlusCircle className="h-5 w-5" />
          {t('dashboard.createNewBill')}
        </Button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500">{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.tone}`} />
              </div>
              <div className={`mt-2 text-lg font-bold ${kpi.tone} dark:text-cream-100`}>{kpi.value}</div>
            </Card>
          );
        })}
      </div>

      {/* Sales Chart */}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-maroon-900 dark:text-cream-100">{t('dashboard.salesChart')}</h3>
          <div className="flex gap-1 rounded-lg bg-cream-100 p-1 dark:bg-gray-800">
            {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setChartRange(r)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  chartRange === r
                    ? 'bg-maroon-800 text-white'
                    : 'text-gray-600 hover:text-maroon-900 dark:text-gray-300'
                }`}
              >
                {t(`dashboard.${r}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val) => formatINR(Number(val))} />
              <Bar dataKey="sales" fill="#800020" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Bottom Grid: Recent Transactions & Best Selling */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-maroon-900 dark:text-cream-100">
              {t('dashboard.recentTransactions')}
            </h3>
            <Button size="sm" variant="ghost" onClick={() => onNavigate('invoices')}>
              {t('common.all')}
            </Button>
          </div>
          {invoices.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">{t('dashboard.noData')}</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {invoices.slice(0, 6).map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <div className="font-semibold text-maroon-900 dark:text-cream-100">
                      {inv.bill_number} • {inv.customer_name_snapshot}
                    </div>
                    <div className="text-xs text-gray-500">{formatDateTimeIST(inv.created_at)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">{formatINR(inv.grand_total)}</div>
                    <Badge tone={inv.status === 'cancelled' ? 'danger' : inv.payment_status === 'paid' ? 'success' : 'warning'}>
                      {inv.status === 'cancelled' ? 'Cancelled' : t(`paymentStatus.${inv.payment_status}`)}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-3 text-base font-semibold text-maroon-900 dark:text-cream-100">
            {t('dashboard.bestSelling')}
          </h3>
          {bestSelling.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">{t('dashboard.noData')}</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {bestSelling.map((item, i) => (
                <div key={i} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <div className="font-medium">{language === 'gu' ? item.nameGu : item.nameEn}</div>
                    <div className="text-xs text-gray-500">Qty: {formatIndianNumber(item.qty, 2)}</div>
                  </div>
                  <div className="font-bold text-maroon-800 dark:text-cream-100">{formatINR(item.revenue)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
