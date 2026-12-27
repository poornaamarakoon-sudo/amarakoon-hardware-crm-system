import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Printer,
  ReceiptText,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  BatchRecord,
  CustomerRecord,
  ItemRecord,
  PaymentMethod,
  SaleRecord,
  ShopSettings,
} from '../types';
import { formatCurrency, formatDate, todayIso } from '../utils/format';
import {
  Button,
  EmptyState,
  Field,
  Input,
  SectionHeader,
  SegmentedTabs,
  Select,
  StatusLabel,
} from '../components/ui/Primitives';

interface CartLine {
  key: string;
  itemId: string;
  itemName: string;
  brandName: string;
  unit: string;
  batchId: string;
  quantity: number;
  unitPrice: number;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Card', 'Bank Transfer', 'Mobile Wallet'];

export function PosView({
  items,
  batches,
  customers,
  settings,
  onRefresh,
  onPrintSale,
  onToast,
}: {
  items: ItemRecord[];
  batches: BatchRecord[];
  customers: CustomerRecord[];
  settings: ShopSettings;
  onRefresh: () => Promise<void>;
  onPrintSale: (sale: SaleRecord, mode: 'a4' | 'thermal') => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState(customers[0]?.id || 'CUS-WALK');
  const [saleDate, setSaleDate] = useState(todayIso());
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(settings.defaultTaxRate || 0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastSale, setLastSale] = useState<SaleRecord | null>(null);

  const catalogFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.brandName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, search]);

  function eligibleBatchesFor(itemId: string): BatchRecord[] {
    return batches.filter(
      (b) => b.itemId === itemId && b.remainingQuantity > 0 && b.status !== 'Expired'
    );
  }

  function addItemToCart(item: ItemRecord) {
    const avail = eligibleBatchesFor(item.id);
    if (avail.length === 0) {
      onToast('error', `No unexpired stock available for ${item.brandName} — ${item.name}.`);
      return;
    }
    const fefoBatch = avail[0];
    setCart((prev) => {
      const existing = prev.find((l) => l.itemId === item.id && l.batchId === fefoBatch.id);
      if (existing) {
        return prev.map((l) =>
          l.key === existing.key
            ? { ...l, quantity: Math.min(fefoBatch.remainingQuantity, l.quantity + 1) }
            : l
        );
      }
      return [
        ...prev,
        {
          key: `${item.id}-${fefoBatch.id}-${Date.now()}`,
          itemId: item.id,
          itemName: item.name,
          brandName: item.brandName,
          unit: item.unit,
          batchId: fefoBatch.id,
          quantity: 1,
          unitPrice: item.sellingPrice,
        },
      ];
    });
    setLastSale(null);
  }

  const subtotal = useMemo(
    () => cart.reduce((acc, l) => acc + l.quantity * l.unitPrice, 0),
    [cart]
  );
  const safeDiscount = Math.min(subtotal, Math.max(0, discount));
  const taxable = Math.max(0, subtotal - safeDiscount);
  const taxAmount = Math.round(taxable * (Math.max(0, taxRate) / 100) * 100) / 100;
  const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;
  const paidNumeric = amountPaid === '' ? grandTotal : Math.max(0, Number(amountPaid) || 0);
  const remainingBalance = Math.max(0, Math.round((grandTotal - paidNumeric) * 100) / 100);
  const paymentStatus =
    grandTotal === 0 ? 'Unpaid' : remainingBalance === 0 ? 'Paid' : paidNumeric > 0 ? 'Partial' : 'Unpaid';

  async function handleCompleteSale(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) {
      onToast('error', 'Add at least one item to complete a sale.');
      return;
    }
    setSubmitting(true);
    try {
      const sale = await api.createSale({
        customerId,
        saleDate,
        items: cart.map((l) => ({
          itemId: l.itemId,
          batchId: l.batchId || undefined,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
        discount: safeDiscount,
        taxRate,
        amountPaid: paidNumeric,
        paymentMethod,
        notes,
      });
      setLastSale(sale);
      setCart([]);
      setDiscount(0);
      setAmountPaid('');
      setNotes('');
      await onRefresh();
      onToast('success', `Invoice ${sale.invoiceNumber} saved (${formatCurrency(sale.grandTotal, settings)}).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to complete sale.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Point of Sale (Counter Billing)"
        description="Auto-selects earliest-expiring active batch (FEFO) with manual override, credit tracking, and instant invoice/receipt printing."
      />

      {lastSale && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                Sale Completed · <span className="font-mono">{lastSale.invoiceNumber}</span>
              </p>
              <p className="text-xs text-emerald-800 mt-0.5 font-mono tabular-nums">
                {lastSale.customerName} · Total {formatCurrency(lastSale.grandTotal, settings)} · {lastSale.paymentStatus} ({lastSale.paymentMethod})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => onPrintSale(lastSale, 'a4')}>
              <FileText className="w-3.5 h-3.5" />
              Print Invoice
            </Button>
            <Button variant="primary" size="sm" onClick={() => onPrintSale(lastSale, 'thermal')}>
              <ReceiptText className="w-3.5 h-3.5" />
              Print Thermal Receipt
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Product Picker */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item name, brand (e.g. S-LON, INSEE), or SKU..."
                className="pl-9 text-xs"
              />
            </div>
          </div>
          <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
            {catalogFiltered.map((item) => {
              const outOfStock = (item.totalStock ?? 0) <= 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addItemToCart(item)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {item.brandName} · <span className="font-mono">{item.sku}</span> · {item.category}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-4">
                    <div>
                      <p className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                        {formatCurrency(item.sellingPrice, settings)}
                      </p>
                      <p
                        className={`text-[11px] font-mono tabular-nums ${
                          outOfStock ? 'text-red-600 font-medium' : 'text-slate-500'
                        }`}
                      >
                        {outOfStock ? 'Out of stock' : `${item.totalStock} ${item.unit} avail`}
                      </p>
                    </div>
                    <Plus className="w-4 h-4 text-amber-600 shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Invoice Cart & Checkout */}
        <form
          onSubmit={handleCompleteSale}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Customer">
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.customerType})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Sale Date">
              <Input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Invoice Items ({cart.length})
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
                Select construction items on the left to build the invoice.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {cart.map((line) => {
                  const availBatches = eligibleBatchesFor(line.itemId);
                  return (
                    <div
                      key={line.key}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {line.brandName} — {line.itemName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((l) => l.key !== line.key))}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Remove line"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-5">
                          <select
                            value={line.batchId}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, batchId: e.target.value } : l
                                )
                              )
                            }
                            className="w-full text-[11px] font-mono rounded border border-slate-200 bg-white px-2 py-1"
                          >
                            {availBatches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.batchNumber} ({b.remainingQuantity})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-3">
                          <input
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? { ...l, quantity: Math.max(1, Number(e.target.value) || 1) }
                                    : l
                                )
                              )
                            }
                            className="w-full text-xs font-mono text-right rounded border border-slate-200 bg-white px-2 py-1 tabular-nums"
                          />
                        </div>
                        <div className="col-span-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                          {formatCurrency(line.quantity * line.unitPrice, settings)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-3 grid grid-cols-2 gap-3">
            <Field label={`Discount (${settings.currency})`}>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className="font-mono tabular-nums text-xs py-1.5"
              />
            </Field>
            <Field label="Tax Rate (%)">
              <Input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
                className="font-mono tabular-nums text-xs py-1.5"
              />
            </Field>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal, settings)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-mono tabular-nums">-{formatCurrency(safeDiscount, settings)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax ({taxRate}%)</span>
              <span className="font-mono tabular-nums">{formatCurrency(taxAmount, settings)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-200">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(grandTotal, settings)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Payment Method">
              <Select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="text-xs py-1.5"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>{pm}</option>
                ))}
              </Select>
            </Field>
            <Field label={`Amount Paid (${settings.currency})`} hint="Leave blank for full payment">
              <Input
                type="number"
                min={0}
                max={grandTotal}
                step="0.01"
                value={amountPaid}
                placeholder={grandTotal.toFixed(2)}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="font-mono tabular-nums text-xs py-1.5"
              />
            </Field>
          </div>

          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-slate-500">
              Remaining Balance:{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {formatCurrency(remainingBalance, settings)}
              </span>
            </span>
            <StatusLabel
              tone={
                paymentStatus === 'Paid'
                  ? 'positive'
                  : paymentStatus === 'Partial'
                  ? 'warning'
                  : 'danger'
              }
            >
              {paymentStatus}
            </StatusLabel>
          </div>

          <Field label="Invoice Notes (optional)">
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Site location, vehicle number, delivery instructions"
              className="text-xs py-1.5"
            />
          </Field>

          <Button
            type="submit"
            variant="primary"
            className="w-full py-2.5"
            disabled={submitting || cart.length === 0}
          >
            {submitting ? 'Completing Sale...' : `Complete Sale · ${formatCurrency(grandTotal, settings)}`}
          </Button>
        </form>
      </div>
    </div>
  );
}

export function SalesHistoryView({
  sales,
  settings,
  onPrintSale,
  onNewSale,
}: {
  sales: SaleRecord[];
  settings: ShopSettings;
  onPrintSale: (sale: SaleRecord, mode: 'a4' | 'thermal') => void;
  onNewSale: () => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SaleRecord['paymentStatus']>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [sales, search, statusFilter]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Sales History & Invoices"
        description="Browse completed counter bills, check credit balances, and reprint A4 invoices or thermal receipts."
        actions={
          <Button variant="primary" size="sm" onClick={onNewSale}>
            <Plus className="w-3.5 h-3.5" />
            New Sale
          </Button>
        }
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedTabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All Invoices', count: sales.length },
            { value: 'Paid', label: 'Paid', count: sales.filter((s) => s.paymentStatus === 'Paid').length },
            { value: 'Partial', label: 'Partial', count: sales.filter((s) => s.paymentStatus === 'Partial').length },
            { value: 'Unpaid', label: 'Unpaid', count: sales.filter((s) => s.paymentStatus === 'Unpaid').length },
          ]}
        />
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice # or customer..."
            className="pl-9 py-1.5 text-xs"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No invoices found"
          description="Try another filter or record a counter sale."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <th className="py-3 px-4 font-medium">Invoice #</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium text-right">Grand Total</th>
                  <th className="py-3 px-4 font-medium text-right">Paid</th>
                  <th className="py-3 px-4 font-medium text-right">Balance</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {s.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {formatDate(s.saleDate)}
                    </td>
                    <td className="py-3 px-4 text-slate-800">{s.customerName}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{s.paymentMethod}</td>
                    <td className="py-3 px-4 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(s.grandTotal, settings)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrency(s.amountPaid, settings)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(s.remainingBalance, settings)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={
                          s.paymentStatus === 'Paid'
                            ? 'positive'
                            : s.paymentStatus === 'Partial'
                            ? 'warning'
                            : 'danger'
                        }
                      >
                        {s.paymentStatus}
                      </StatusLabel>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onPrintSale(s, 'a4')}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                          title="Print A4 Invoice"
                        >
                          <Printer className="w-3 h-3" />
                          A4
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintSale(s, 'thermal')}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                          title="Print 80mm Thermal Receipt"
                        >
                          <ReceiptText className="w-3 h-3" />
                          80mm
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
