import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Check, Globe, Lock } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { apiRequest } from '@/lib/api';
import { getIndianFinancialYear } from '@/lib/format';
import { Button, Card, Input, Select } from '@/components/ui';
import type { Language, LocalUser, PaperSize } from '@/types/database';

export function OnboardingFlow() {
  const { t } = useTranslation();
  const {
    languageSelected,
    language,
    confirmWelcomeLanguage,
    initialized,
    setAuthenticatedUser,
    addToast
  } = useApp();

  const [selectedLang, setSelectedLang] = useState<Language>(language);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [ownerName, setOwnerName] = useState('Owner');
  const [busy, setBusy] = useState(false);

  // Business Setup state
  const [nameGu, setNameGu] = useState('માઁ મેજીક ગૃહ ઉદ્યોગ');
  const [nameEn, setNameEn] = useState('Maa Majic Gruh Udyog');
  const [address, setAddress] = useState('');
  const [mobile1, setMobile1] = useState('');
  const [mobile2, setMobile2] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [invoicePrefix, setInvoicePrefix] = useState('MMG');
  const [financialYear, setFinancialYear] = useState(getIndianFinancialYear());
  const [paperSize, setPaperSize] = useState<PaperSize>('A4');

  // Step 1: Welcome Language Selection
  if (!languageSelected) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-cream-100 via-cream-50 to-maroon-50 p-4 dark:from-gray-950 dark:to-gray-900">
        <Card className="w-full max-w-lg border-maroon-200 p-6 sm:p-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-maroon-800 text-2xl font-bold text-cream-100 shadow-md">
              માઁ
            </div>
            <h1 className="text-2xl font-bold text-maroon-900 dark:text-cream-100">
              માઁ મેજીક ગૃહ ઉદ્યોગ
            </h1>
            <p className="mt-1 text-sm font-medium text-maroon-700 dark:text-maroon-300">
              Maa Majic Gruh Udyog — Local Billing &amp; Inventory
            </p>
            <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
              તમારી પસંદગીની ભાષા પસંદ કરો / Select your preferred language
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSelectedLang('gu')}
              className={`flex items-center justify-between rounded-xl border-2 p-4 text-left transition ${
                selectedLang === 'gu'
                  ? 'border-maroon-800 bg-maroon-50 dark:bg-maroon-950/40'
                  : 'border-gray-200 hover:border-maroon-300 dark:border-gray-700'
              }`}
            >
              <div>
                <div className="text-lg font-bold text-maroon-900 dark:text-cream-100">ગુજરાતી</div>
                <div className="text-xs text-gray-500">Gujarati</div>
              </div>
              {selectedLang === 'gu' && <Check className="h-5 w-5 text-maroon-800" />}
            </button>

            <button
              type="button"
              onClick={() => setSelectedLang('en')}
              className={`flex items-center justify-between rounded-xl border-2 p-4 text-left transition ${
                selectedLang === 'en'
                  ? 'border-maroon-800 bg-maroon-50 dark:bg-maroon-950/40'
                  : 'border-gray-200 hover:border-maroon-300 dark:border-gray-700'
              }`}
            >
              <div>
                <div className="text-lg font-bold text-maroon-900 dark:text-cream-100">English</div>
                <div className="text-xs text-gray-500">અંગ્રેજી</div>
              </div>
              {selectedLang === 'en' && <Check className="h-5 w-5 text-maroon-800" />}
            </button>
          </div>

          <Button
            className="mt-6 w-full"
            size="lg"
            onClick={() => confirmWelcomeLanguage(selectedLang)}
          >
            <Globe className="h-4 w-4" />
            {selectedLang === 'gu' ? 'આગળ વધો' : 'Continue'}
          </Button>
        </Card>
      </div>
    );
  }

  // Step 2A: First-time Initial Setup (Creates Admin + Local SQLite DB + 11 Gujarati Products)
  if (!initialized) {
    const handleBootstrap = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      try {
        const res = await apiRequest<{ token: string; user: LocalUser }>('/api/bootstrap', {
          method: 'POST',
          body: JSON.stringify({
            username,
            password,
            ownerName,
            nameGu,
            nameEn,
            address,
            mobile1,
            mobile2,
            gstNumber,
            invoicePrefix,
            financialYear,
            defaultLanguage: language,
            printerPaperSize: paperSize
          })
        });
        await setAuthenticatedUser(res.user, res.token);
        addToast('success', 'Local SQLite database & business initialized!');
      } catch (err) {
        addToast('error', err instanceof Error ? err.message : 'Setup failed');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 p-4 dark:bg-gray-950">
        <Card className="w-full max-w-2xl border-maroon-200 p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-maroon-800 text-cream-100">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-maroon-900 dark:text-cream-100">
                {t('onboarding.setupTitle')}
              </h2>
              <p className="text-xs text-gray-500">{t('onboarding.setupSubtitle')}</p>
            </div>
          </div>

          <form onSubmit={handleBootstrap} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Admin Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            <Input label="Admin Password (min 4 chars)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={4} required />
            <Input label="Owner Name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
            <Input label="Business Name (Gujarati)" value={nameGu} onChange={(e) => setNameGu(e.target.value)} required />
            <Input label="Business Name (English)" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
            <Input label="GST Number (Optional)" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} />
            <div className="sm:col-span-2">
              <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Shop / Factory address..." />
            </div>
            <Input label="Mobile Number 1" value={mobile1} onChange={(e) => setMobile1(e.target.value)} />
            <Input label="Mobile Number 2 (Optional)" value={mobile2} onChange={(e) => setMobile2(e.target.value)} />
            <Input label="Invoice Prefix" value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} required />
            <Input label="Financial Year" value={financialYear} onChange={(e) => setFinancialYear(e.target.value)} required />
            <div className="sm:col-span-2">
              <Select label="Printer Paper Size" value={paperSize} onChange={(e) => setPaperSize(e.target.value as PaperSize)}>
                <option value="A4">A4 (Standard)</option>
                <option value="A5">A5 (Half Page)</option>
                <option value="80mm">80mm Thermal</option>
                <option value="58mm">58mm Thermal</option>
              </Select>
            </div>

            <div className="mt-2 sm:col-span-2">
              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {busy ? t('common.loading') : t('onboarding.finishSetup')}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  // Step 2B: Returning User / Mobile Wi-Fi Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: LocalUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      await setAuthenticatedUser(res.user, res.token);
      addToast('success', 'Signed in');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream-100 p-4 dark:bg-gray-950">
      <Card className="w-full max-w-md border-maroon-200 p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-maroon-800 text-lg font-bold text-cream-100">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-bold text-maroon-900 dark:text-cream-100">
            {t('onboarding.signInTitle')}
          </h2>
          <p className="mt-1 text-xs text-gray-500">{t('app.nameGu')} • {t('app.nameEn')}</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <Input label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          <Input label={t('onboarding.password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Button type="submit" className="w-full" size="lg" disabled={busy}>
            {busy ? t('common.loading') : t('onboarding.signIn')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
