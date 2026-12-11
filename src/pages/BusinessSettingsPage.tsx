import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Save, Smartphone, Wifi } from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '@/context/AppContext';
import { apiRequest } from '@/lib/api';
import { Button, Card, Input, Select } from '@/components/ui';
import type { InvoiceStyle, Language, PaperSize } from '@/types/database';

declare global {
  interface Window {
    electronAPI?: {
      isElectron: boolean;
      selectBackupFolder: () => Promise<string | null>;
    };
  }
}

export function BusinessSettingsPage() {
  const { t } = useTranslation();
  const { business, settings, networkInfo, setLanguage, refreshAllData, addToast } = useApp();

  const [nameGu, setNameGu] = useState(business?.name_gu ?? '');
  const [nameEn, setNameEn] = useState(business?.name_en ?? '');
  const [logoUrl, setLogoUrl] = useState(business?.logo_url ?? '');
  const [address, setAddress] = useState(settings?.address ?? '');
  const [mobile1, setMobile1] = useState(settings?.mobile_1 ?? '');
  const [mobile2, setMobile2] = useState(settings?.mobile_2 ?? '');
  const [gstNumber, setGstNumber] = useState(settings?.gst_number ?? '');
  const [invoicePrefix, setInvoicePrefix] = useState(settings?.invoice_prefix ?? 'MMG');
  const [financialYear, setFinancialYear] = useState(settings?.financial_year ?? '2026-27');
  const [defaultLang, setDefaultLang] = useState<Language>(settings?.default_language ?? 'gu');
  const [invLang, setInvLang] = useState<Language>(settings?.default_invoice_language ?? 'gu');
  const [invStyle, setInvStyle] = useState<InvoiceStyle>(settings?.default_invoice_style ?? 'traditional');
  const [paperSize, setPaperSize] = useState<PaperSize>(settings?.printer_paper_size ?? 'A4');
  const [taxEnabled, setTaxEnabled] = useState(settings?.tax_enabled ?? false);
  const [taxRate, setTaxRate] = useState(String(settings?.default_tax_rate ?? 0));
  const [termsGu, setTermsGu] = useState(settings?.terms_gu ?? '');
  const [termsEn, setTermsEn] = useState(settings?.terms_en ?? '');
  const [backupDir, setBackupDir] = useState(settings?.backup_dir ?? '');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const primaryLanUrl = networkInfo?.lanUrls?.[0] ?? '';

  useEffect(() => {
    if (!primaryLanUrl) return;
    QRCode.toDataURL(primaryLanUrl, { width: 160, margin: 1 }).then(setQrDataUrl).catch(() => {});
  }, [primaryLanUrl]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogoUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handlePickBackupFolder = async () => {
    if (window.electronAPI?.selectBackupFolder) {
      const picked = await window.electronAPI.selectBackupFolder();
      if (picked) setBackupDir(picked);
    } else {
      addToast('info', 'Enter a folder path on this PC (e.g., D:\\Backups\\MAAMAJIC) or use the Windows desktop app folder picker.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setSaving(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          business: { name_gu: nameGu, name_en: nameEn, logo_url: logoUrl || null },
          settings: {
            address,
            mobile_1: mobile1,
            mobile_2: mobile2,
            gst_number: gstNumber,
            invoice_prefix: invoicePrefix,
            financial_year: financialYear,
            default_language: defaultLang,
            default_invoice_language: invLang,
            default_invoice_style: invStyle,
            printer_paper_size: paperSize,
            tax_enabled: taxEnabled,
            default_tax_rate: Number(taxRate) || 0,
            terms_gu: termsGu,
            terms_en: termsEn,
            backup_dir: backupDir
          }
        })
      });

      await setLanguage(defaultLang);
      await refreshAllData();
      addToast('success', 'Business settings saved to local SQLite');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mobile Wi-Fi Access & QR Code */}
      <Card className="border-maroon-200 bg-cream-50 dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-maroon-900 dark:text-cream-100">
              <Smartphone className="h-5 w-5" />
              <span>Mobile Access on Local Wi-Fi (ફોન પર વાપરો)</span>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Connect your Android/iPhone to the same Wi-Fi router, scan the QR code or open the URL below, and sign in with your local username &amp; password. Not exposed to the internet.
            </p>
            {networkInfo?.lanUrls?.length ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {networkInfo.lanUrls.map((u) => (
                  <span key={u} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-mono text-xs font-semibold text-maroon-900 shadow-xs dark:bg-gray-950 dark:text-cream-100">
                    <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                    {u}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-amber-700">No active Wi-Fi/LAN IPv4 network detected.</p>
            )}
            <p className="text-[11px] text-gray-500">
              SQLite Database Path: <code className="rounded bg-gray-200 px-1 dark:bg-gray-800">{networkInfo?.dbPath}</code>
            </p>
          </div>
          {qrDataUrl && (
            <div className="shrink-0 rounded-xl border border-maroon-200 bg-white p-2 shadow-sm">
              <img src={qrDataUrl} alt="Local Wi-Fi QR Code" className="h-32 w-32" />
            </div>
          )}
        </div>
      </Card>

      <form onSubmit={handleSave} className="space-y-6">
        <Card className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Business Name (Gujarati)" value={nameGu} onChange={(e) => setNameGu(e.target.value)} required />
          <Input label="Business Name (English)" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
          <div className="sm:col-span-2">
            <Input label="Business Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <Input label="Mobile Number 1" value={mobile1} onChange={(e) => setMobile1(e.target.value)} />
          <Input label="Mobile Number 2" value={mobile2} onChange={(e) => setMobile2(e.target.value)} />
          <Input label="GST Number" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} />
          <div>
            <span className="block text-xs font-medium text-gray-700 dark:text-gray-300">Business Logo</span>
            <input type="file" accept="image/*" onChange={handleLogoUpload} className="mt-1 text-xs" />
          </div>
          <Input label="Invoice Prefix" value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} required />
          <Input label="Financial Year" value={financialYear} onChange={(e) => setFinancialYear(e.target.value)} required />
          <Select label="App Language" value={defaultLang} onChange={(e) => setDefaultLang(e.target.value as Language)}>
            <option value="gu">ગુજરાતી</option>
            <option value="en">English</option>
          </Select>
          <Select label="Default Invoice Language" value={invLang} onChange={(e) => setInvLang(e.target.value as Language)}>
            <option value="gu">ગુજરાતી</option>
            <option value="en">English</option>
          </Select>
          <Select label="Default Invoice Style" value={invStyle} onChange={(e) => setInvStyle(e.target.value as InvoiceStyle)}>
            <option value="traditional">Traditional Maroon</option>
            <option value="modern">Modern Clean</option>
          </Select>
          <Select label="Printer Paper Size" value={paperSize} onChange={(e) => setPaperSize(e.target.value as PaperSize)}>
            <option value="A4">A4</option>
            <option value="A5">A5</option>
            <option value="80mm">80mm Thermal</option>
            <option value="58mm">58mm Thermal</option>
          </Select>

          <div className="sm:col-span-2 flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Automatic & Manual Backup Folder (Drive / USB)"
                value={backupDir}
                onChange={(e) => setBackupDir(e.target.value)}
                placeholder={networkInfo?.defaultBackupDir}
              />
            </div>
            <Button type="button" variant="outline" onClick={() => void handlePickBackupFolder()}>
              <FolderOpen className="h-4 w-4" />
              Browse
            </Button>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={taxEnabled} onChange={(e) => setTaxEnabled(e.target.checked)} />
            <span>Enable GST / Tax on Bills</span>
          </label>
          <Input label="Default Tax Rate (%)" type="number" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
          <label className="block space-y-1">
            <span className="text-xs font-medium">Terms &amp; Conditions (Gujarati)</span>
            <textarea rows={3} value={termsGu} onChange={(e) => setTermsGu(e.target.value)} className="w-full rounded-lg border border-gray-300 p-2 text-sm dark:border-gray-700 dark:bg-gray-950" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium">Terms &amp; Conditions (English)</span>
            <textarea rows={3} value={termsEn} onChange={(e) => setTermsEn(e.target.value)} className="w-full rounded-lg border border-gray-300 p-2 text-sm dark:border-gray-700 dark:bg-gray-950" />
          </label>
        </Card>

        <Button type="submit" size="lg" disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? t('common.loading') : t('common.save')}
        </Button>
      </form>
    </div>
  );
}
