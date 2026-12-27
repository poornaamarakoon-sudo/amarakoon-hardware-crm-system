import React, { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken } from './lib/api';
import type {
  AppView,
  BootstrapPayload,
  DashboardSummary,
  SaleRecord,
  SheetsStatus,
  StaffUser,
} from './types';
import { AuthGate } from './components/AuthGate';
import { AppShell } from './components/AppShell';
import { PrintPreviewModal } from './components/PrintPreview';
import { ToastNotice } from './components/ui/Primitives';
import { DashboardView } from './views/DashboardView';
import { ItemsView, BatchesView } from './views/CatalogViews';
import { PosView, SalesHistoryView } from './views/SalesViews';
import { CustomersView, SuppliersView } from './views/PartiesViews';
import {
  PurchasesView,
  ExpensesView,
  SettlementsView,
  ReturnsView,
} from './views/OperationsViews';
import { ReportsView } from './views/ReportsView';
import { StaffView, AuditLogView, SettingsView } from './views/AdminViews';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [sheetsStatus, setSheetsStatus] = useState<SheetsStatus>({
    mode: 'demo_fallback',
    configured: false,
    missingVars: [],
    sheetIdMasked: null,
    clientEmailMasked: null,
  });
  const [user, setUser] = useState<StaffUser | null>(null);
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [quickOpen, setQuickOpen] = useState<'item' | 'customer' | 'supplier' | 'purchase' | 'expense' | null>(null);
  const [printState, setPrintState] = useState<{ sale: SaleRecord; mode: 'a4' | 'thermal' } | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const refreshData = useCallback(async () => {
    const [boot, dash] = await Promise.all([api.bootstrap(), api.dashboard()]);
    setData(boot);
    setSummary(dash);
    setSheetsStatus(boot.sheetsStatus);
  }, []);

  useEffect(() => {
    api
      .authStatus()
      .then((res) => {
        setInitialized(res.initialized);
        setSheetsStatus(res.sheetsStatus);
        if (res.user) setUser(res.user);
      })
      .catch((err) => {
        console.error('Auth status check failed:', err);
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshData().catch((err) => {
      showToast('error', err instanceof Error ? err.message : 'Unable to load ERP data.');
    });
  }, [user, refreshData, showToast]);

  const handleLogout = async () => {
    await api.logout().catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setData(null);
    setSummary(null);
    setActiveView('dashboard');
    api.authStatus().then((res) => {
      setInitialized(res.initialized);
      setSheetsStatus(res.sheetsStatus);
    });
  };

  const handleQuickAction = (
    action: 'sale' | 'item' | 'customer' | 'supplier' | 'purchase' | 'expense'
  ) => {
    if (action === 'sale') {
      setActiveView('pos');
      return;
    }
    setQuickOpen(action);
    if (action === 'item') setActiveView('items');
    if (action === 'customer') setActiveView('customers');
    if (action === 'supplier') setActiveView('suppliers');
    if (action === 'purchase') setActiveView('purchases');
    if (action === 'expense') setActiveView('expenses');
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Loading BuildCore Hardware ERP...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        initialized={initialized}
        sheetsStatus={sheetsStatus}
        onAuthenticated={(u) => {
          setInitialized(true);
          setUser(u);
        }}
      />
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Syncing hardware inventory &amp; ledgers...</p>
      </div>
    );
  }

  return (
    <>
      <AppShell
        activeView={activeView}
        onNavigate={setActiveView}
        user={user}
        settings={data.settings}
        sheetsStatus={data.sheetsStatus}
        onLogout={handleLogout}
      >
        {activeView === 'dashboard' && (
          <DashboardView
            summary={summary}
            settings={data.settings}
            role={user.role}
            onNavigate={setActiveView}
            onQuickAction={handleQuickAction}
          />
        )}

        {activeView === 'pos' && (
          <PosView
            items={data.items}
            batches={data.batches}
            customers={data.customers}
            settings={data.settings}
            onRefresh={refreshData}
            onPrintSale={(sale, mode) => setPrintState({ sale, mode })}
            onToast={showToast}
          />
        )}

        {activeView === 'sales' && (
          <SalesHistoryView
            sales={data.sales}
            settings={data.settings}
            onPrintSale={(sale, mode) => setPrintState({ sale, mode })}
            onNewSale={() => setActiveView('pos')}
          />
        )}

        {activeView === 'items' && (
          <ItemsView
            items={data.items}
            suppliers={data.suppliers}
            settings={data.settings}
            role={user.role}
            autoOpenNew={quickOpen === 'item'}
            onClearAutoOpen={() => setQuickOpen(null)}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'batches' && (
          <BatchesView
            batches={data.batches}
            items={data.items}
            suppliers={data.suppliers}
            settings={data.settings}
            role={user.role}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'customers' && (
          <CustomersView
            customers={data.customers}
            settings={data.settings}
            role={user.role}
            autoOpenNew={quickOpen === 'customer'}
            onClearAutoOpen={() => setQuickOpen(null)}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'suppliers' && user.role === 'Admin' && (
          <SuppliersView
            suppliers={data.suppliers}
            settings={data.settings}
            autoOpenNew={quickOpen === 'supplier'}
            onClearAutoOpen={() => setQuickOpen(null)}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'purchases' && user.role === 'Admin' && (
          <PurchasesView
            purchases={data.purchases}
            items={data.items}
            suppliers={data.suppliers}
            settings={data.settings}
            autoOpenNew={quickOpen === 'purchase'}
            onClearAutoOpen={() => setQuickOpen(null)}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'expenses' && user.role === 'Admin' && (
          <ExpensesView
            expenses={data.expenses}
            settings={data.settings}
            autoOpenNew={quickOpen === 'expense'}
            onClearAutoOpen={() => setQuickOpen(null)}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'settlements' && (
          <SettlementsView
            settlements={data.settlements}
            expenses={data.expenses}
            customers={data.customers}
            suppliers={data.suppliers}
            settings={data.settings}
            role={user.role}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'returns' && user.role === 'Admin' && (
          <ReturnsView
            returns={data.returns}
            sales={data.sales}
            purchases={data.purchases}
            items={data.items}
            batches={data.batches}
            customers={data.customers}
            suppliers={data.suppliers}
            settings={data.settings}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'reports' && user.role === 'Admin' && (
          <ReportsView
            sales={data.sales}
            purchases={data.purchases}
            expenses={data.expenses}
            items={data.items}
            batches={data.batches}
            settings={data.settings}
          />
        )}

        {activeView === 'staff' && user.role === 'Admin' && (
          <StaffView
            staff={data.staff}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}

        {activeView === 'audit' && user.role === 'Admin' && (
          <AuditLogView logs={data.auditLogs} />
        )}

        {activeView === 'settings' && user.role === 'Admin' && (
          <SettingsView
            settings={data.settings}
            sheetsStatus={data.sheetsStatus}
            onRefresh={refreshData}
            onToast={showToast}
          />
        )}
      </AppShell>

      <PrintPreviewModal
        sale={printState?.sale || null}
        settings={data.settings}
        mode={printState?.mode || 'a4'}
        onModeChange={(mode) =>
          setPrintState((prev) => (prev ? { ...prev, mode } : null))
        }
        onClose={() => setPrintState(null)}
      />

      <ToastNotice toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
