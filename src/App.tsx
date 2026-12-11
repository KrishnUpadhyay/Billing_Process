import React, { useState } from 'react';
import { AppProvider, useApp } from '@/context/AppContext';
import { OnboardingFlow } from '@/components/OnboardingFlow';
import { AppShell, type PageId } from '@/components/AppShell';
import { DashboardPage } from '@/pages/DashboardPage';
import { NewBillPage } from '@/pages/NewBillPage';
import { ProductsPage } from '@/pages/ProductsPage';
import { StockManagementPage } from '@/pages/StockManagementPage';
import { PurchasesPage } from '@/pages/PurchasesPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { CustomerLedgerPage } from '@/pages/CustomerLedgerPage';
import { InvoiceHistoryPage } from '@/pages/InvoiceHistoryPage';
import { PaymentsPage } from '@/pages/PaymentsPage';
import { SalesReportsPage } from '@/pages/SalesReportsPage';
import { BackupRestorePage } from '@/pages/BackupRestorePage';
import { BusinessSettingsPage } from '@/pages/BusinessSettingsPage';
import { UserManagementPage } from '@/pages/UserManagementPage';
import { HelpSupportPage } from '@/pages/HelpSupportPage';

function AppRouter() {
  const { authLoading, languageSelected, user, business } = useApp();
  const [activePage, setActivePage] = useState<PageId>('dashboard');

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 dark:bg-gray-950">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-maroon-800 border-t-transparent" />
      </div>
    );
  }

  if (!languageSelected || !user || !business) {
    return <OnboardingFlow />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActivePage} />;
      case 'new-bill':
        return <NewBillPage />;
      case 'products':
        return <ProductsPage />;
      case 'stock':
        return <StockManagementPage />;
      case 'purchases':
        return <PurchasesPage />;
      case 'customers':
        return <CustomersPage />;
      case 'ledger':
        return <CustomerLedgerPage />;
      case 'invoices':
        return <InvoiceHistoryPage />;
      case 'payments':
        return <PaymentsPage />;
      case 'reports':
        return <SalesReportsPage />;
      case 'backup':
        return <BackupRestorePage />;
      case 'settings':
        return <BusinessSettingsPage />;
      case 'users':
        return <UserManagementPage />;
      case 'help':
        return <HelpSupportPage />;
    }
  };

  return (
    <AppShell activePage={activePage} onNavigate={setActivePage}>
      {renderPage()}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
