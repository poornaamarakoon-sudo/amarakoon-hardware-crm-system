import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  BatchRecord,
  ExpenseRecord,
  ItemRecord,
  PurchaseRecord,
  SaleRecord,
  ShopSettings,
} from '../types';
import { daysUntil, downloadCsv, formatCurrency, formatDate } from '../utils/format';
import { Button, SectionHeader, SegmentedTabs, StatusLabel } from '../components/ui/Primitives';

type ReportTab = 'sales' | 'purchases' | 'pnl' | 'valuation' | 'fefo';
type SalesGroup = 'date' | 'category' | 'item' | 'customer';

export function ReportsView({
  sales,
  purchases,
  expenses,
  items,
  batches,
  settings,
}: {
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  items: ItemRecord[];
  batches: BatchRecord[];
  settings: ShopSettings;
}) {
  const [tab, setTab] = useState<ReportTab>('sales');
  const [salesGroup, setSalesGroup] = useState<SalesGroup>('item');

  const salesRows = useMemo(() => {
    const map = new Map<string, { key: string; label: string; qty: number; revenue: number; profit: number }>();
    sales.forEach((sale) => {
      if (salesGroup === 'date') {
        const curr = map.get(sale.saleDate) || { key: sale.saleDate, label: formatDate(sale.saleDate), qty: 0, revenue: 0, profit: 0 };
        const cogs = sale.items.reduce((a, l) => a + l.quantity * l.unitCost, 0);
        curr.qty += sale.items.reduce((a, l) => a + l.quantity, 0);
        curr.revenue += sale.grandTotal;
        curr.profit += sale.grandTotal - sale.taxAmount - cogs;
        map.set(sale.saleDate, curr);
      } else if (salesGroup === 'customer') {
        const curr = map.get(sale.customerId) || { key: sale.customerId, label: sale.customerName, qty: 0, revenue: 0, profit: 0 };
        const cogs = sale.items.reduce((a, l) => a + l.quantity * l.unitCost, 0);
        curr.qty += sale.items.reduce((a, l) => a + l.quantity, 0);
        curr.revenue += sale.grandTotal;
        curr.profit += sale.grandTotal - sale.taxAmount - cogs;
        map.set(sale.customerId, curr);
      } else {
        sale.items.forEach((line) => {
          const itemMeta = items.find((i) => i.id === line.itemId);
          const groupKey = salesGroup === 'category' ? itemMeta?.category || 'General' : line.itemId;
          const label = salesGroup === 'category' ? groupKey : `${line.brandName} — ${line.itemName}`;
          const curr = map.get(groupKey) || { key: groupKey, label, qty: 0, revenue: 0, profit: 0 };
          curr.qty += line.quantity;
          curr.revenue += line.lineTotal;
          curr.profit += line.lineTotal - line.quantity * line.unitCost;
          map.set(groupKey, curr);
        });
      }
    });
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [sales, items, salesGroup]);

  const pnl = useMemo(() => {
    const revenue = sales.reduce((a, s) => a + (s.grandTotal - s.taxAmount), 0);
    const cogs = sales.reduce(
      (a, s) => a + s.items.reduce((x, l) => x + l.quantity * l.unitCost, 0),
      0
    );
    const grossProfit = revenue - cogs;
    const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);
    const expenseByCat = new Map<string, number>();
    expenses.forEach((e) => expenseByCat.set(e.category, (expenseByCat.get(e.category) || 0) + e.amount));
    return {
      revenue,
      cogs,
      grossProfit,
      totalExpenses,
      netProfit: grossProfit - totalExpenses,
      categories: [...expenseByCat.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [sales, expenses]);

  const valuationRows = useMemo(() => {
    return items.map((item) => {
      const itemBatches = batches.filter((b) => b.itemId === item.id && b.remainingQuantity > 0);
      const qty = itemBatches.reduce((a, b) => a + b.remainingQuantity, 0);
      const costValue = itemBatches.reduce((a, b) => a + b.remainingQuantity * b.unitCost, 0);
      const retailValue = qty * item.sellingPrice;
      return { item, qty, costValue, retailValue, potentialMargin: retailValue - costValue };
    });
  }, [items, batches]);

  const fefoRows = useMemo(() => {
    return batches
      .filter((b) => b.remainingQuantity > 0 && b.expiryDate)
      .map((b) => {
        const d = daysUntil(b.expiryDate) ?? 999;
        const bucket = d < 0 ? 'Expired' : d <= 30 ? '0–30 Days' : d <= 90 ? '31–90 Days' : 'Safe (90+ Days)';
        return { batch: b, daysLeft: d, bucket, riskValue: b.remainingQuantity * b.unitCost };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [batches]);

  function exportActiveReport() {
    if (tab === 'sales') {
      downloadCsv(
        `sales-by-${salesGroup}.csv`,
        ['Group', 'Units Sold', `Revenue (${settings.currency})`, `Gross Profit (${settings.currency})`],
        salesRows.map((r) => [r.label, r.qty, r.revenue.toFixed(2), r.profit.toFixed(2)])
      );
    } else if (tab === 'purchases') {
      downloadCsv(
        'purchases-report.csv',
        ['PO Number', 'Supplier', 'Date', 'Status', 'Total', 'Paid', 'Balance'],
        purchases.map((p) => [p.poNumber, p.supplierName, p.orderDate, p.status, p.grandTotal, p.amountPaid, p.remainingBalance])
      );
    } else if (tab === 'pnl') {
      downloadCsv(
        'profit-and-loss.csv',
        ['Line Item', `Amount (${settings.currency})`],
        [
          ['Net Revenue (Excl. Tax)', pnl.revenue.toFixed(2)],
          ['Cost of Goods Sold', pnl.cogs.toFixed(2)],
          ['Gross Profit', pnl.grossProfit.toFixed(2)],
          ...pnl.categories.map(([cat, amt]) => [`Expense: ${cat}`, amt.toFixed(2)]),
          ['Total Operating Expenses', pnl.totalExpenses.toFixed(2)],
          ['Net Profit', pnl.netProfit.toFixed(2)],
        ]
      );
    } else if (tab === 'valuation') {
      downloadCsv(
        'inventory-valuation.csv',
        ['SKU', 'Brand', 'Item', 'Qty On Hand', 'Cost Value', 'Retail Value', 'Potential Margin'],
        valuationRows.map((r) => [r.item.sku, r.item.brandName, r.item.name, r.qty, r.costValue.toFixed(2), r.retailValue.toFixed(2), r.potentialMargin.toFixed(2)])
      );
    } else {
      downloadCsv(
        'fefo-shelf-life-audit.csv',
        ['Batch', 'Brand', 'Item', 'Best Before', 'Days Left', 'Risk Bucket', 'Qty Left', 'At-Risk Cost'],
        fefoRows.map((r) => [r.batch.batchNumber, r.batch.brandName, r.batch.itemName, r.batch.expiryDate, r.daysLeft, r.bucket, r.batch.remainingQuantity, r.riskValue.toFixed(2)])
      );
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Reports & Analytics"
        description="Operational sales breakdowns, P&L statement, inventory valuation, and shelf-life FEFO risk audit."
        actions={
          <Button variant="secondary" size="sm" onClick={exportActiveReport}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </Button>
        }
      />

      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'sales', label: 'Sales Report' },
          { value: 'purchases', label: 'Purchase Report' },
          { value: 'pnl', label: 'Profit & Loss' },
          { value: 'valuation', label: 'Inventory Valuation' },
          { value: 'fefo', label: 'Shelf-Life Audit (FEFO)' },
        ]}
      />

      {tab === 'sales' && (
        <div className="space-y-4">
          <SegmentedTabs
            value={salesGroup}
            onChange={setSalesGroup}
            options={[
              { value: 'item', label: 'By Item' },
              { value: 'category', label: 'By Category' },
              { value: 'customer', label: 'By Customer' },
              { value: 'date', label: 'By Date' },
            ]}
          />
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <th className="py-3 px-4 font-medium">Dimension</th>
                  <th className="py-3 px-4 font-medium text-right">Units Sold</th>
                  <th className="py-3 px-4 font-medium text-right">Revenue</th>
                  <th className="py-3 px-4 font-medium text-right">Gross Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salesRows.map((r) => (
                  <tr key={r.key} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{r.label}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{r.qty}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">{formatCurrency(r.revenue, settings)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">{formatCurrency(r.profit, settings)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'purchases' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">PO Number</th>
                <th className="py-3 px-4 font-medium">Supplier</th>
                <th className="py-3 px-4 font-medium">Order Date</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Total</th>
                <th className="py-3 px-4 font-medium text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">{p.poNumber}</td>
                  <td className="py-3 px-4 text-slate-800">{p.supplierName}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">{formatDate(p.orderDate)}</td>
                  <td className="py-3 px-4">
                    <StatusLabel tone={p.status === 'Received' ? 'positive' : 'warning'}>{p.status}</StatusLabel>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">{formatCurrency(p.grandTotal, settings)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{formatCurrency(p.remainingBalance, settings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'pnl' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-3 text-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Profit &amp; Loss Statement (All Recorded Periods)</h2>
          <div className="flex justify-between py-1.5">
            <span className="text-slate-700">Net Sales Revenue (Excl. Tax)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">{formatCurrency(pnl.revenue, settings)}</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span className="text-slate-600">Less: Cost of Goods Sold (Batch Cost)</span>
            <span className="font-mono tabular-nums text-slate-700">-{formatCurrency(pnl.cogs, settings)}</span>
          </div>
          <div className="flex justify-between py-2.5 border-y border-slate-200 font-semibold">
            <span className="text-slate-900">Gross Profit</span>
            <span className="font-mono tabular-nums text-emerald-700">{formatCurrency(pnl.grossProfit, settings)}</span>
          </div>
          <div className="pt-2 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">Operating Expenses</p>
            {pnl.categories.map(([cat, amt]) => (
              <div key={cat} className="flex justify-between text-xs pl-3">
                <span className="text-slate-600">{cat}</span>
                <span className="font-mono tabular-nums text-slate-700">{formatCurrency(amt, settings)}</span>
              </div>
            ))}
            <div className="flex justify-between py-2 border-t border-slate-100 text-xs font-semibold">
              <span className="text-slate-800">Total Operating Expenses</span>
              <span className="font-mono tabular-nums text-slate-900">-{formatCurrency(pnl.totalExpenses, settings)}</span>
            </div>
          </div>
          <div className="flex justify-between py-3 border-t-2 border-slate-900 text-base font-bold">
            <span className="text-slate-900">Net Profit / (Loss)</span>
            <span className={`font-mono tabular-nums ${pnl.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
              {formatCurrency(pnl.netProfit, settings)}
            </span>
          </div>
        </div>
      )}

      {tab === 'valuation' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">Item &amp; Brand</th>
                <th className="py-3 px-4 font-medium text-right">Qty On Hand</th>
                <th className="py-3 px-4 font-medium text-right">Cost Value</th>
                <th className="py-3 px-4 font-medium text-right">Retail Value</th>
                <th className="py-3 px-4 font-medium text-right">Potential Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {valuationRows.map((r) => (
                <tr key={r.item.id}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{r.item.name}</p>
                    <p className="text-[11px] text-slate-500">{r.item.brandName} · <span className="font-mono">{r.item.sku}</span></p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{r.qty} {r.item.unit}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{formatCurrency(r.costValue, settings)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">{formatCurrency(r.retailValue, settings)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">{formatCurrency(r.potentialMargin, settings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'fefo' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">Batch #</th>
                <th className="py-3 px-4 font-medium">Item &amp; Brand</th>
                <th className="py-3 px-4 font-medium">Best Before</th>
                <th className="py-3 px-4 font-medium text-right">Days Left</th>
                <th className="py-3 px-4 font-medium">Risk Bucket</th>
                <th className="py-3 px-4 font-medium text-right">Qty Left</th>
                <th className="py-3 px-4 font-medium text-right">At-Risk Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fefoRows.map((r) => (
                <tr key={r.batch.id}>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">{r.batch.batchNumber}</td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{r.batch.itemName}</p>
                    <p className="text-[11px] text-slate-500">{r.batch.brandName}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700">{formatDate(r.batch.expiryDate)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">{r.daysLeft}d</td>
                  <td className="py-3 px-4">
                    <StatusLabel
                      tone={r.bucket === 'Expired' ? 'danger' : r.bucket === '0–30 Days' ? 'warning' : 'positive'}
                    >
                      {r.bucket}
                    </StatusLabel>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">{r.batch.remainingQuantity}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">{formatCurrency(r.riskValue, settings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
