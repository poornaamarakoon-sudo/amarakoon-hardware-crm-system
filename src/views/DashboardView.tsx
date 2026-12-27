import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  ShoppingCart,
  PackagePlus,
  UserPlus,
  Truck,
  ClipboardPlus,
  Wallet,
  ArrowUpRight,
} from 'lucide-react';
import type {
  AppView,
  DashboardSummary,
  ShopSettings,
  UserRole,
} from '../types';
import { formatCompactCurrency, formatCurrency, formatDate } from '../utils/format';
import { Button, SectionHeader, StatusLabel } from '../components/ui/Primitives';

export function DashboardView({
  summary,
  settings,
  role,
  onNavigate,
  onQuickAction,
}: {
  summary: DashboardSummary | null;
  settings: ShopSettings;
  role: UserRole;
  onNavigate: (view: AppView) => void;
  onQuickAction: (action: 'sale' | 'item' | 'customer' | 'supplier' | 'purchase' | 'expense') => void;
}) {
  if (!summary) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 bg-slate-200/70 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const quickActions: Array<{
    id: 'sale' | 'item' | 'customer' | 'supplier' | 'purchase' | 'expense';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }> = [
    { id: 'sale', label: 'New Sale', icon: ShoppingCart },
    { id: 'item', label: 'Add Item', icon: PackagePlus, adminOnly: true },
    { id: 'customer', label: 'Add Customer', icon: UserPlus },
    { id: 'supplier', label: 'Add Supplier', icon: Truck, adminOnly: true },
    { id: 'purchase', label: 'Record Purchase', icon: ClipboardPlus, adminOnly: true },
    { id: 'expense', label: 'Record Expense', icon: Wallet, adminOnly: true },
  ];

  const primaryMetrics = [
    {
      label: "Today's Sales",
      value: formatCurrency(summary.todaySales, settings),
      sub: `Profit today: ${formatCurrency(summary.todayProfit, settings)}`,
    },
    {
      label: 'Monthly Sales',
      value: formatCurrency(summary.monthlySales, settings),
      sub: `Net monthly profit: ${formatCurrency(summary.monthlyProfit, settings)}`,
    },
    {
      label: 'Inventory Value (Cost)',
      value: formatCurrency(summary.inventoryValue, settings),
      sub: `Retail est. ${formatCurrency(summary.inventoryRetailValue, settings)}`,
    },
    {
      label: 'Customer Receivables',
      value: formatCurrency(summary.customerReceivables, settings),
      sub: `${summary.totalCustomers} registered accounts`,
    },
  ];

  const secondaryMetrics = [
    {
      label: 'Supplier Payables',
      value: formatCurrency(summary.supplierPayables, settings),
      action: () => role === 'Admin' && onNavigate('suppliers'),
    },
    {
      label: 'Low Stock Alerts',
      value: String(summary.lowStockItems.length),
      tone: summary.lowStockItems.length > 0 ? 'warning' : 'positive',
      action: () => onNavigate('items'),
    },
    {
      label: 'Out-of-Stock Items',
      value: String(summary.outOfStockItems.length),
      tone: summary.outOfStockItems.length > 0 ? 'danger' : 'positive',
      action: () => onNavigate('items'),
    },
    {
      label: 'Shelf-Life Alerts',
      value: String(summary.expiringBatches.length),
      tone: summary.expiringBatches.length > 0 ? 'danger' : 'positive',
      action: () => onNavigate('batches'),
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Operations Overview"
        description={`${settings.shopName} · Live sales, inventory valuation, receivables, and batch alerts.`}
      />

      {/* Quick Actions Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {quickActions
          .filter((a) => !a.adminOnly || role === 'Admin')
          .map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.id}
                variant={action.id === 'sale' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => onQuickAction(action.id)}
              >
                <Icon className="w-3.5 h-3.5" />
                {action.label}
              </Button>
            );
          })}
      </div>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {primaryMetrics.map((m) => (
          <div
            key={m.label}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <p className="text-xs font-medium text-slate-500">{m.label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {m.value}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">{m.sub}</p>
          </div>
        ))}
      </div>

      {/* Secondary Alert & Payable Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {secondaryMetrics.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={s.action}
            className="text-left px-5 py-4 hover:bg-slate-50/80 transition-colors cursor-pointer"
          >
            <p className="text-xs text-slate-500">{s.label}</p>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span
                className={`text-lg font-semibold font-mono tabular-nums ${
                  s.tone === 'danger'
                    ? 'text-red-700'
                    : s.tone === 'warning'
                    ? 'text-amber-700'
                    : 'text-slate-900'
                }`}
              >
                {s.value}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </div>
          </button>
        ))}
      </div>

      {/* Sales & Profit Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">14-Day Sales Trend</h2>
              <p className="text-xs text-slate-500">Daily gross invoice revenue ({settings.currency})</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.dailyChart} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactCurrency(Number(v), '')}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value) => [formatCurrency(Number(value), settings), 'Sales']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#d97706"
                  strokeWidth={2}
                  fill="url(#salesFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Daily Gross Profit</h2>
              <p className="text-xs text-slate-500">Revenue less batch cost of goods sold ({settings.currency})</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.dailyChart} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactCurrency(Number(v), '')}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value) => [formatCurrency(Number(value), settings), 'Profit']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="profit" fill="#0f172a" radius={[4, 4, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tables Row: Top Selling Items & Stock/Expiry Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Top Selling Construction Items</h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
            >
              View Sales
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2.5 px-5 font-medium">Item &amp; Brand</th>
                  <th className="py-2.5 px-3 font-medium text-right">Qty Sold</th>
                  <th className="py-2.5 px-5 font-medium text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.topSellingItems.map((item) => (
                  <tr key={item.itemId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.brandName} · {item.category}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {item.qtySold}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatCurrency(item.revenue, settings)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Stock &amp; Shelf-Life Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('batches')}
              className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
            >
              Inspect Batches
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {[
              ...summary.outOfStockItems.map((i) => ({
                id: `oos-${i.id}`,
                title: `${i.brandName} — ${i.name}`,
                meta: `${i.sku} · Min threshold ${i.minStockThreshold} ${i.unit}`,
                status: 'Out of Stock',
                tone: 'danger' as const,
              })),
              ...summary.lowStockItems.map((i) => ({
                id: `low-${i.id}`,
                title: `${i.brandName} — ${i.name}`,
                meta: `Remaining ${i.totalStock ?? 0} ${i.unit} · Threshold ${i.minStockThreshold}`,
                status: 'Low Stock',
                tone: 'warning' as const,
              })),
              ...summary.expiringBatches.map((b) => ({
                id: `exp-${b.id}`,
                title: `${b.brandName} — ${b.itemName}`,
                meta: `Batch ${b.batchNumber} · ${b.remainingQuantity} left · Best before ${formatDate(b.expiryDate)}`,
                status: b.status,
                tone: b.status === 'Expired' ? ('danger' as const) : ('warning' as const),
              })),
            ]
              .slice(0, 6)
              .map((alert) => (
                <div key={alert.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 truncate">{alert.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate font-mono tabular-nums">
                      {alert.meta}
                    </p>
                  </div>
                  <StatusLabel tone={alert.tone}>{alert.status}</StatusLabel>
                </div>
              ))}
            {summary.outOfStockItems.length === 0 &&
              summary.lowStockItems.length === 0 &&
              summary.expiringBatches.length === 0 && (
                <p className="px-5 py-8 text-xs text-slate-500 text-center">
                  All stocked construction items and shelf-life batches are healthy.
                </p>
              )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Purchases & Recently Added Items */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Purchases</h2>
            {role === 'Admin' && (
              <button
                type="button"
                onClick={() => onNavigate('purchases')}
                className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
              >
                Manage POs
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {summary.recentPurchases.map((po) => (
              <div key={po.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">
                    <span className="font-mono">{po.poNumber}</span> · {po.supplierName}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {formatDate(po.orderDate)} · {po.items.length} line item(s)
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-mono font-medium tabular-nums text-slate-900">
                    {formatCurrency(po.grandTotal, settings)}
                  </p>
                  <StatusLabel tone={po.status === 'Received' ? 'positive' : 'warning'}>
                    {po.status}
                  </StatusLabel>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Catalog Items</h2>
            <button
              type="button"
              onClick={() => onNavigate('items')}
              className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
            >
              Open Catalog
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {summary.recentItems.map((item) => (
              <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">{item.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {item.brandName} · {item.category} · <span className="font-mono">{item.sku}</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-mono font-medium tabular-nums text-slate-900">
                    {formatCurrency(item.sellingPrice, settings)}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Stock: {item.totalStock ?? 0} {item.unit}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
