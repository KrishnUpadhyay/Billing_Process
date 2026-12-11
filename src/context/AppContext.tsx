import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiRequest, getAuthToken, setAuthToken } from '@/lib/api';
import { getPref, setPref } from '@/lib/offlineDb';
import type {
  AuditLog,
  BackupHistoryItem,
  Business,
  BusinessMember,
  BusinessSettings,
  Customer,
  CustomerLedgerEntry,
  Invoice,
  Language,
  LocalUser,
  NetworkInfo,
  Payment,
  Product,
  ProductCategory,
  Purchase,
  StockMovement,
  SyncState,
  UserRole
} from '@/types/database';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  text: string;
}

interface AppContextValue {
  user: LocalUser | null;
  initialized: boolean;
  authLoading: boolean;
  dataLoading: boolean;
  languageSelected: boolean;
  language: Language;
  setLanguage: (lang: Language) => Promise<void>;
  confirmWelcomeLanguage: (lang: Language) => Promise<void>;
  darkMode: boolean;
  toggleDarkMode: () => Promise<void>;
  business: Business | null;
  settings: BusinessSettings | null;
  networkInfo: NetworkInfo | null;
  userRole: UserRole;
  members: BusinessMember[];
  categories: ProductCategory[];
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  payments: Payment[];
  purchases: Purchase[];
  stockMovements: StockMovement[];
  customerLedger: CustomerLedgerEntry[];
  auditLogs: AuditLog[];
  backupHistory: BackupHistoryItem[];
  syncState: SyncState;
  pendingSyncCount: number;
  toasts: ToastMessage[];
  addToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  setAuthenticatedUser: (user: LocalUser, token: string) => Promise<void>;
  refreshAllData: () => Promise<void>;
  syncNow: () => Promise<void>;
  queueOrExecuteInvoice: (
    payload: Record<string, unknown>,
    optimisticInvoice: Invoice
  ) => Promise<{ billNumber: string; offline: boolean }>;
  queueOrExecutePayment: (payload: {
    customer_id: string | null;
    invoice_id: string | null;
    amount: number;
    payment_method: 'cash' | 'upi' | 'bank_transfer';
    note: string;
    idempotency_key: string;
  }) => Promise<{ offline: boolean }>;
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const [user, setUser] = useState<LocalUser | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [languageSelected, setLanguageSelected] = useState(false);
  const [language, setLangState] = useState<Language>('gu');
  const [darkMode, setDarkMode] = useState(false);

  const [business, setBusiness] = useState<Business | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('admin');
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [customerLedger, setCustomerLedger] = useState<CustomerLedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [backupHistory, setBackupHistory] = useState<BackupHistoryItem[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('synced');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    (async () => {
      const savedLang = await getPref<Language | null>('language', null);
      const savedDark = await getPref<boolean>('darkMode', false);
      if (savedLang) {
        setLanguageSelected(true);
        setLangState(savedLang);
        await i18n.changeLanguage(savedLang);
      }
      setDarkMode(savedDark);
      document.documentElement.classList.toggle('dark', savedDark);
    })();
  }, [i18n]);

  const setLanguage = useCallback(
    async (lang: Language) => {
      setLangState(lang);
      setLanguageSelected(true);
      await setPref('language', lang);
      await i18n.changeLanguage(lang);
      if (getAuthToken()) {
        try {
          await apiRequest('/api/preferences', {
            method: 'POST',
            body: JSON.stringify({ preferred_language: lang })
          });
        } catch {
          // ignore
        }
      }
    },
    [i18n]
  );

  const confirmWelcomeLanguage = useCallback(
    async (lang: Language) => {
      await setLanguage(lang);
    },
    [setLanguage]
  );

  const toggleDarkMode = useCallback(async () => {
    const next = !darkMode;
    setDarkMode(next);
    await setPref('darkMode', next);
    document.documentElement.classList.toggle('dark', next);
    if (getAuthToken()) {
      try {
        await apiRequest('/api/preferences', {
          method: 'POST',
          body: JSON.stringify({ dark_mode: next })
        });
      } catch {
        // ignore
      }
    }
  }, [darkMode]);

  const refreshAllData = useCallback(async () => {
    if (!getAuthToken()) return;
    setDataLoading(true);
    setSyncState('syncing');
    try {
      const data = await apiRequest<{
        business: Business;
        settings: BusinessSettings;
        members: BusinessMember[];
        categories: ProductCategory[];
        products: Product[];
        customers: Customer[];
        invoices: Invoice[];
        payments: Payment[];
        purchases: Purchase[];
        stockMovements: StockMovement[];
        customerLedger: CustomerLedgerEntry[];
        auditLogs: AuditLog[];
        backupHistory: BackupHistoryItem[];
        networkInfo: NetworkInfo;
      }>('/api/data');

      setBusiness(data.business);
      setSettings(data.settings);
      setMembers(data.members);
      setCategories(data.categories);
      setProducts(data.products);
      setCustomers(data.customers);
      setInvoices(data.invoices);
      setPayments(data.payments);
      setPurchases(data.purchases);
      setStockMovements(data.stockMovements);
      setCustomerLedger(data.customerLedger);
      setAuditLogs(data.auditLogs);
      setBackupHistory(data.backupHistory);
      setNetworkInfo(data.networkInfo);
      setInitialized(true);
      setSyncState('synced');
    } catch (err) {
      setSyncState('sync_failed');
      addToast('error', err instanceof Error ? err.message : 'Failed to load local database');
    } finally {
      setDataLoading(false);
    }
  }, [addToast]);

  // Initial check: server status + existing token
  useEffect(() => {
    (async () => {
      try {
        const status = await apiRequest<{ initialized: boolean }>('/api/status');
        setInitialized(status.initialized);
        const token = getAuthToken();
        if (token && status.initialized) {
          const me = await apiRequest<{ user: LocalUser }>('/api/auth/me');
          setUser(me.user);
          setUserRole(me.user.role);
        }
      } catch {
        setAuthToken(null);
      } finally {
        setAuthLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (user) {
      void refreshAllData();
    }
  }, [user, refreshAllData]);

  const setAuthenticatedUser = useCallback(async (nextUser: LocalUser, token: string) => {
    setAuthToken(token);
    setUser(nextUser);
    setUserRole(nextUser.role);
    setInitialized(true);
  }, []);

  const syncNow = useCallback(async () => {
    await refreshAllData();
  }, [refreshAllData]);

  const queueOrExecuteInvoice = useCallback(
    async (payload: Record<string, unknown>, _optimisticInvoice: Invoice) => {
      const res = await apiRequest<{ id: string; bill_number: string }>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await refreshAllData();
      return { billNumber: res.bill_number, offline: false };
    },
    [refreshAllData]
  );

  const queueOrExecutePayment = useCallback(
    async (payload: {
      customer_id: string | null;
      invoice_id: string | null;
      amount: number;
      payment_method: 'cash' | 'upi' | 'bank_transfer';
      note: string;
      idempotency_key: string;
    }) => {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await refreshAllData();
      return { offline: false };
    },
    [refreshAllData]
  );

  const signOut = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    setBusiness(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        initialized,
        authLoading,
        dataLoading,
        languageSelected,
        language,
        setLanguage,
        confirmWelcomeLanguage,
        darkMode,
        toggleDarkMode,
        business,
        settings,
        networkInfo,
        userRole,
        members,
        categories,
        products,
        customers,
        invoices,
        payments,
        purchases,
        stockMovements,
        customerLedger,
        auditLogs,
        backupHistory,
        syncState,
        pendingSyncCount: 0,
        toasts,
        addToast,
        dismissToast,
        setAuthenticatedUser,
        refreshAllData,
        syncNow,
        queueOrExecuteInvoice,
        queueOrExecutePayment,
        signOut
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
