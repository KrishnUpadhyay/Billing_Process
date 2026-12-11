import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, DatabaseBackup, Download, FolderOpen, Upload } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { apiRequest, getAuthToken } from '@/lib/api';
import { formatDateTimeIST, getISTDateKey } from '@/lib/format';
import { Badge, Button, Card } from '@/components/ui';

export function BackupRestorePage() {
  const { t } = useTranslation();
  const {
    business,
    settings,
    networkInfo,
    products,
    customers,
    invoices,
    payments,
    purchases,
    stockMovements,
    customerLedger,
    backupHistory,
    refreshAllData,
    addToast
  } = useApp();

  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [customDir, setCustomDir] = useState(settings?.backup_dir || '');

  const handlePickFolder = async () => {
    if (window.electronAPI?.selectBackupFolder) {
      const picked = await window.electronAPI.selectBackupFolder();
      if (picked) setCustomDir(picked);
    } else {
      addToast('info', 'Use Business Settings to set a custom folder path.');
    }
  };

  const createSqliteBackup = async () => {
    setCreating(true);
    try {
      const res = await apiRequest<{ filePath: string; verified: boolean }>('/api/backups/create', {
        method: 'POST',
        body: JSON.stringify({ backup_dir: customDir })
      });
      await refreshAllData();
      addToast('success', `Verified SQLite backup saved: ${res.filePath}`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setCreating(false);
    }
  };

  const handleRestoreSqlite = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Db = btoa(binary);
      await apiRequest('/api/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ base64Db })
      });
      addToast('success', 'Database verified & restored! Reloading...');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setRestoring(false);
    }
  };

  const exportJson = () => {
    if (!business) return;
    const bundle = {
      exported_at_utc: new Date().toISOString(),
      business,
      settings,
      products,
      customers,
      invoices,
      payments,
      purchases,
      stockMovements,
      customerLedger
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maa-meldi-backup-${getISTDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'JSON backup exported');
  };

  const exportProductsCsv = () => {
    const rows = [
      ['SKU', 'Name Gujarati', 'Name English', 'Unit', 'Kg Per Box', 'Purchase Price', 'Retail Price', 'Wholesale Price', 'Stock'],
      ...products.map((p) => [
        p.sku,
        `"${p.name_gu}"`,
        `"${p.name_en}"`,
        p.stock_unit,
        String(p.kg_per_box),
        String(p.purchase_price),
        String(p.retail_price),
        String(p.wholesale_price),
        String(p.available_qty)
      ])
    ];
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `products-backup-${getISTDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'Products CSV exported');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center gap-2 font-semibold text-maroon-900 dark:text-cream-100">
            <DatabaseBackup className="h-5 w-5" />
            <span>SQLite Database Backup (Automatic Daily + Manual)</span>
          </div>
          <p className="text-xs text-gray-500">
            Creates a timestamped, integrity-verified <code>.db</code> backup without overwriting previous backups.
          </p>
          <div className="flex items-center gap-2">
            <input
              value={customDir}
              onChange={(e) => setCustomDir(e.target.value)}
              placeholder={networkInfo?.defaultBackupDir}
              className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs dark:border-gray-700 dark:bg-gray-950"
            />
            <Button type="button" size="sm" variant="outline" onClick={() => void handlePickFolder()}>
              <FolderOpen className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void createSqliteBackup()} disabled={creating}>
              <DatabaseBackup className="h-4 w-4" />
              {creating ? t('common.loading') : 'Create Verified Backup'}
            </Button>
            <Button variant="outline" onClick={exportJson}>
              <Download className="h-4 w-4" />
              {t('common.exportJson')}
            </Button>
            <Button variant="outline" onClick={exportProductsCsv}>
              <Download className="h-4 w-4" />
              CSV
            </Button>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 font-semibold text-maroon-900 dark:text-cream-100">
            <Upload className="h-5 w-5" />
            <span>Restore SQLite Backup (.db)</span>
          </div>
          <p className="text-xs text-gray-500">
            Verifies SQLite integrity first and creates a safety backup of your current database before restoring.
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-maroon-200 px-4 py-2 text-sm font-medium hover:bg-cream-50 dark:border-gray-700">
            <Upload className="h-4 w-4" />
            <span>{restoring ? t('common.loading') : 'Select .db Backup File'}</span>
            <input type="file" accept=".db" onChange={(e) => void handleRestoreSqlite(e)} className="hidden" />
          </label>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        <div className="border-b border-gray-100 px-4 py-3 font-semibold dark:border-gray-800">
          Backup History
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-cream-50 uppercase text-gray-600 dark:bg-gray-950">
            <tr>
              <th className="px-4 py-2.5">Date &amp; Time (IST)</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">File Path</th>
              <th className="px-4 py-2.5">Integrity</th>
              <th className="px-4 py-2.5 text-right">Download</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {backupHistory.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-2.5">{formatDateTimeIST(b.created_at)}</td>
                <td className="px-4 py-2.5 uppercase">{b.export_type.replace('_', ' ')}</td>
                <td className="px-4 py-2.5 font-mono text-[11px]">{b.file_path}</td>
                <td className="px-4 py-2.5">
                  <Badge tone="success">
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Verified
                  </Badge>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <a
                    href={`/api/backups/download/${b.id}?token=${encodeURIComponent(getAuthToken() || '')}`}
                    className="inline-flex items-center gap-1 text-maroon-800 hover:underline dark:text-cream-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .db
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
