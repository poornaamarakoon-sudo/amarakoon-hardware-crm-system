import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Receipt,
  Package,
  Layers,
  Users,
  Truck,
  ClipboardList,
  Wallet,
  ArrowLeftRight,
  RotateCcw,
  BarChart3,
  UserCog,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  HardHat,
  Plus,
} from 'lucide-react';
import type { AppView, SheetsStatus, ShopSettings, StaffUser } from '../types';
import { Button } from './ui/Primitives';

interface NavGroup {
  label: string;
  items: Array<{
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Sales',
    items: [
      { id: 'pos', label: 'Point of Sale', icon: ShoppingCart },
      { id: 'sales', label: 'Sales History', icon: Receipt },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { id: 'items', label: 'Items Catalog', icon: Package },
      { id: 'batches', label: 'Batch & Shelf-Life', icon: Layers },
      { id: 'purchases', label: 'Purchasing', icon: ClipboardList, adminOnly: true },
    ],
  },
  {
    label: 'Parties',
    items: [
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'suppliers', label: 'Suppliers', icon: Truck, adminOnly: true },
    ],
  },
  {
    label: 'Finance',
    items: [
      { id: 'expenses', label: 'Expenses', icon: Wallet, adminOnly: true },
      { id: 'settlements', label: 'Settlements', icon: ArrowLeftRight },
      { id: 'returns', label: 'Returns', icon: RotateCcw, adminOnly: true },
      { id: 'reports', label: 'Reports & P&L', icon: BarChart3, adminOnly: true },
    ],
  },
  {
    label: 'Administration',
    items: [
      { id: 'staff', label: 'Staff & Roles', icon: UserCog, adminOnly: true },
      { id: 'audit', label: 'Activity Log', icon: ShieldCheck, adminOnly: true },
      { id: 'settings', label: 'Settings', icon: Settings, adminOnly: true },
    ],
  },
];

const VIEW_LABELS: Record<AppView, { group: string; title: string }> = {
  dashboard: { group: 'Overview', title: 'Dashboard' },
  pos: { group: 'Sales', title: 'Point of Sale' },
  sales: { group: 'Sales', title: 'Sales History' },
  items: { group: 'Inventory', title: 'Items Catalog' },
  batches: { group: 'Inventory', title: 'Batch & Shelf-Life' },
  purchases: { group: 'Inventory', title: 'Purchasing & Invoices' },
  customers: { group: 'Parties', title: 'Customers' },
  suppliers: { group: 'Parties', title: 'Suppliers & Payables' },
  expenses: { group: 'Finance', title: 'Expenses Ledger' },
  settlements: { group: 'Finance', title: 'Settlement Ledger' },
  returns: { group: 'Finance', title: 'Returns & Reversals' },
  reports: { group: 'Finance', title: 'Reports & Analytics' },
  staff: { group: 'Administration', title: 'Staff & Roles' },
  audit: { group: 'Administration', title: 'Activity Audit Log' },
  settings: { group: 'Administration', title: 'Settings' },
};

export function AppShell({
  activeView,
  onNavigate,
  user,
  settings,
  sheetsStatus,
  onLogout,
  children,
}: {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: StaffUser;
  settings: ShopSettings;
  sheetsStatus: SheetsStatus;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const current = VIEW_LABELS[activeView];

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-amber-600 flex items-center justify-center shrink-0">
          <HardHat className="w-4 h-4 text-white" />
        </div>
        <span className="text-sm font-semibold tracking-tight text-slate-900 truncate">
          {settings.shopName.split('&')[0].trim() || 'BuildCore ERP'}
        </span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.adminOnly || user.role === 'Admin'
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-amber-50 text-amber-800'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-amber-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3 shrink-0 bg-slate-50/60">
        <div className="text-[11px] text-slate-500">
          <p className="font-medium text-slate-700">
            {sheetsStatus.configured ? 'Google Sheets Live' : 'Demo Sample Data'}
          </p>
          <p className="mt-0.5">
            {sheetsStatus.configured
              ? 'Synced via Service Account'
              : 'Configure Sheets in Settings'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer shrink-0"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 no-print">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200 fixed inset-y-0 left-0 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white h-full border-r border-slate-200 flex flex-col">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {current.group}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {current.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleNav('pos')}
            >
              <Plus className="w-3.5 h-3.5" />
              New Sale
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
