import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Boxes,
  CheckCircle2,
  CloudOff,
  CreditCard,
  DatabaseBackup,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PlusCircle,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sun,
  Users,
  UserCog,
  Wifi,
  X
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { cn } from '@/components/ui';

export type PageId =
  | 'dashboard'
  | 'new-bill'
  | 'products'
  | 'stock'
  | 'purchases'
  | 'customers'
  | 'ledger'
  | 'invoices'
  | 'payments'
  | 'reports'
  | 'backup'
  | 'settings'
  | 'users'
  | 'help';

interface NavItem {
  id: PageId;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { id: 'new-bill', labelKey: 'nav.newBill', icon: PlusCircle },
  { id: 'products', labelKey: 'nav.products', icon: Package },
  { id: 'stock', labelKey: 'nav.stock', icon: Boxes },
  { id: 'purchases', labelKey: 'nav.purchases', icon: ShoppingBag, adminOnly: true },
  { id: 'customers', labelKey: 'nav.customers', icon: Users },
  { id: 'ledger', labelKey: 'nav.ledger', icon: BookOpen },
  { id: 'invoices', labelKey: 'nav.invoices', icon: FileText },
  { id: 'payments', labelKey: 'nav.payments', icon: CreditCard },
  { id: 'reports', labelKey: 'nav.reports', icon: BarChart3, adminOnly: true },
  { id: 'backup', labelKey: 'nav.backup', icon: DatabaseBackup, adminOnly: true },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings, adminOnly: true },
  { id: 'users', labelKey: 'nav.users', icon: UserCog, adminOnly: true },
  { id: 'help', labelKey: 'nav.help', icon: HelpCircle }
];

export function AppShell({
  activePage,
  onNavigate,
  children
}: {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const {
    business,
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    syncState,
    pendingSyncCount,
    syncNow,
    userRole,
    signOut,
    toasts,
    dismissToast
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || userRole === 'admin');

  const syncBadge = () => {
    const map = {
      online: { icon: Wifi, cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
      synced: { icon: CheckCircle2, cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
      syncing: { icon: RefreshCw, cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
      offline: { icon: CloudOff, cls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' },
      sync_failed: { icon: AlertTriangle, cls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' }
    };
    const cfg = map[syncState];
    const Icon = cfg.icon;
    return (
      <button
        type="button"
        onClick={() => void syncNow()}
        className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', cfg.cls)}
        title="Click to sync now"
      >
        <Icon className={cn('h-3.5 w-3.5', syncState === 'syncing' && 'animate-spin')} />
        <span className="hidden sm:inline">{t(`sync.${syncState}`)}</span>
      </button>
    );
  };

  return (
    <div className="flex min-h-screen bg-cream-100 text-gray-800 dark:bg-gray-950 dark:text-gray-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print hidden flex-col border-r border-maroon-100 bg-white transition-all duration-200 dark:border-gray-800 dark:bg-gray-900 lg:flex',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-maroon-100 px-4 dark:border-gray-800">
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-maroon-900 dark:text-cream-100">
                {business?.name_gu || t('app.nameGu')}
              </div>
              <div className="truncate text-[11px] text-gray-500">
                {business?.name_en || t('app.nameEn')}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-cream-100 dark:hover:bg-gray-800"
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-maroon-800 text-white shadow-sm'
                    : 'text-gray-700 hover:bg-cream-100 dark:text-gray-300 dark:hover:bg-gray-800'
                )}
                title={collapsed ? t(item.labelKey) : undefined}
              >
                <Icon className="h-5 w-5 shrink-0" />
                {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-maroon-100 p-3 dark:border-gray-800">
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            {!collapsed && <span>{t('nav.logout')}</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-maroon-100 bg-white/95 px-4 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-maroon-900 hover:bg-cream-100 dark:text-cream-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <div className="text-sm font-bold text-maroon-900 dark:text-cream-100">
                {language === 'gu' ? business?.name_gu : business?.name_en}
              </div>
            </div>
            <h1 className="hidden text-lg font-semibold text-maroon-900 dark:text-cream-100 lg:block">
              {t(`nav.${activePage === 'new-bill' ? 'newBill' : activePage}`)}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {syncBadge()}

            <button
              type="button"
              onClick={() => void setLanguage(language === 'gu' ? 'en' : 'gu')}
              className="rounded-lg border border-maroon-200 px-2.5 py-1.5 text-xs font-semibold text-maroon-900 hover:bg-cream-100 dark:border-gray-700 dark:text-cream-100 dark:hover:bg-gray-800"
            >
              {language === 'gu' ? 'EN' : 'ગુજ'}
            </button>

            <button
              type="button"
              onClick={() => void toggleDarkMode()}
              className="rounded-lg p-2 text-gray-600 hover:bg-cream-100 dark:text-gray-300 dark:hover:bg-gray-800"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Pending Offline Sync Warning */}
        {pendingSyncCount > 0 && (
          <div className="no-print flex items-center justify-between bg-amber-100 px-4 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{t('sync.pendingWarning', { count: pendingSyncCount })}</span>
            </div>
            <button
              type="button"
              onClick={() => void syncNow()}
              className="rounded bg-amber-800 px-2.5 py-1 text-white hover:bg-amber-900"
            >
              Sync Now
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 flex w-72 flex-col bg-white p-4 dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between border-b pb-3 dark:border-gray-800">
              <div>
                <div className="font-bold text-maroon-900 dark:text-cream-100">{business?.name_gu}</div>
                <div className="text-xs text-gray-500">{business?.name_en}</div>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                      activePage === item.id
                        ? 'bg-maroon-800 text-white'
                        : 'text-gray-700 hover:bg-cream-100 dark:text-gray-300'
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-700"
            >
              <LogOut className="h-5 w-5" />
              <span>{t('nav.logout')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-maroon-100 bg-white py-1.5 dark:border-gray-800 dark:bg-gray-900 lg:hidden">
        {(
          [
            { id: 'dashboard', icon: LayoutDashboard, label: t('nav.dashboard') },
            { id: 'new-bill', icon: PlusCircle, label: t('nav.newBill') },
            { id: 'products', icon: Package, label: t('nav.products') },
            { id: 'invoices', icon: FileText, label: t('nav.invoices') },
            { id: 'customers', icon: Users, label: t('nav.customers') }
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activePage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={cn(
                'flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium',
                active ? 'text-maroon-800 dark:text-maroon-300' : 'text-gray-500'
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-[64px] truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toasts */}
      <div className="no-print fixed bottom-20 right-4 z-50 flex flex-col gap-2 lg:bottom-4">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              'flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg',
              toast.type === 'success' && 'bg-emerald-600',
              toast.type === 'error' && 'bg-red-600',
              toast.type === 'warning' && 'bg-amber-600',
              toast.type === 'info' && 'bg-maroon-800'
            )}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => dismissToast(toast.id)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
