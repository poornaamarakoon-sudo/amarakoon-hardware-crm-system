import React, { useMemo, useState } from 'react';
import { Plus, PackageCheck, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type {
  BatchRecord,
  CustomerRecord,
  ExpenseCategory,
  ExpenseRecord,
  ItemRecord,
  PaymentMethod,
  PurchaseRecord,
  ReturnRecord,
  SaleRecord,
  SettlementRecord,
  ShopSettings,
  SupplierRecord,
  UserRole,
} from '../types';
import { formatCurrency, formatDate, todayIso } from '../utils/format';
import {
  Button,
  Drawer,
  Field,
  Input,
  SectionHeader,
  SegmentedTabs,
  Select,
  StatusLabel,
} from '../components/ui/Primitives';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Utilities',
  'Salaries',
  'Maintenance',
  'Taxes',
  'Transport',
  'Packaging',
  'Other',
];

export function PurchasesView({
  purchases,
  items,
  suppliers,
  settings,
  autoOpenNew,
  onClearAutoOpen,
  onRefresh,
  onToast,
}: {
  purchases: PurchaseRecord[];
  items: ItemRecord[];
  suppliers: SupplierRecord[];
  settings: ShopSettings;
  autoOpenNew?: boolean;
  onClearAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseRecord | null>(null);
  const [receiveInv, setReceiveInv] = useState('');
  const [saving, setSaving] = useState(false);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [orderDate, setOrderDate] = useState(todayIso());
  const [status, setStatus] = useState<'Ordered' | 'Received'>('Received');
  const [itemId, setItemId] = useState(items[0]?.id || '');
  const [batchNumber, setBatchNumber] = useState('');
  const [mfgDate, setMfgDate] = useState(todayIso());
  const [expiryDate, setExpiryDate] = useState('');
  const [quantity, setQuantity] = useState(50);
  const [unitCost, setUnitCost] = useState(items[0]?.purchasePrice || 0);
  const [amountPaid, setAmountPaid] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank Transfer');
  const [notes, setNotes] = useState('');

  React.useEffect(() => {
    if (autoOpenNew) {
      openCreate();
      onClearAutoOpen?.();
    }
  }, [autoOpenNew]);

  function openCreate() {
    const firstItem = items[0];
    setSupplierId(suppliers[0]?.id || '');
    setSupplierInvoiceNo('');
    setOrderDate(todayIso());
    setStatus('Received');
    setItemId(firstItem?.id || '');
    setBatchNumber(`LOT-${Date.now().toString().slice(-4)}`);
    setMfgDate(todayIso());
    setExpiryDate('');
    setQuantity(50);
    setUnitCost(firstItem?.purchasePrice || 0);
    setAmountPaid(0);
    setNotes('');
    setDrawerOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const po = await api.createPurchase({
        supplierId,
        supplierInvoiceNo,
        orderDate,
        status,
        items: [
          {
            itemId,
            batchNumber,
            manufacturingDate: mfgDate,
            expiryDate,
            quantity,
            unitCost,
          },
        ],
        taxAmount: 0,
        amountPaid,
        paymentMethod,
        notes,
      });
      onToast(
        'success',
        `${po.poNumber} saved as ${po.status}${po.status === 'Received' ? ' — stock batch created.' : '.'}`
      );
      await onRefresh();
      setDrawerOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save purchase.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReceive(e: React.FormEvent) {
    e.preventDefault();
    if (!receiveTarget) return;
    setSaving(true);
    try {
      await api.receivePurchase(receiveTarget.id, receiveInv);
      onToast('success', `Goods received for ${receiveTarget.poNumber}. Inventory batches updated.`);
      await onRefresh();
      setReceiveTarget(null);
      setReceiveInv('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to confirm receipt.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Purchasing & Supplier Invoices"
        description="Log purchase orders, supplier invoices, and confirm goods received to automatically create stock batches."
        actions={
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" />
            Record Purchase
          </Button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">PO / Invoice</th>
                <th className="py-3 px-4 font-medium">Supplier</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Items</th>
                <th className="py-3 px-4 font-medium text-right">Total</th>
                <th className="py-3 px-4 font-medium text-right">Balance</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{po.poNumber}</span>
                    <span className="block text-[10px] text-slate-400">
                      Inv: {po.supplierInvoiceNo || 'Pending'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-800">{po.supplierName}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                    {formatDate(po.orderDate)}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {po.items.map((l, idx) => (
                      <span key={idx} className="block truncate max-w-xs">
                        {l.quantity} × {l.brandName} {l.itemName}
                      </span>
                    ))}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    {formatCurrency(po.grandTotal, settings)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatCurrency(po.remainingBalance, settings)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel tone={po.status === 'Received' ? 'positive' : 'warning'}>
                      {po.status}
                    </StatusLabel>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {po.status === 'Ordered' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setReceiveTarget(po);
                          setReceiveInv(po.supplierInvoiceNo || '');
                        }}
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Receive Goods
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer
        open={drawerOpen}
        title="Record Purchase Order"
        subtitle="Receiving immediately adds the stock batch into inventory."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Supplier">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.companyName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as 'Ordered' | 'Received')}>
                <option value="Received">Goods Received Now</option>
                <option value="Ordered">Purchase Order (Pending)</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Supplier Invoice No.">
              <Input value={supplierInvoiceNo} onChange={(e) => setSupplierInvoiceNo(e.target.value)} placeholder="SUP-INV-1024" />
            </Field>
            <Field label="Order / Received Date">
              <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} required />
            </Field>
          </div>
          <Field label="Item & Brand">
            <Select
              value={itemId}
              onChange={(e) => {
                const chosen = items.find((i) => i.id === e.target.value);
                setItemId(e.target.value);
                if (chosen) setUnitCost(chosen.purchasePrice);
              }}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>{i.brandName} — {i.name}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Batch Number">
              <Input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} required />
            </Field>
            <Field label="Quantity">
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} required />
            </Field>
            <Field label={`Unit Cost (${settings.currency})`}>
              <Input type="number" min={0} step="0.01" value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value))} required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Manufacturing Date">
              <Input type="date" value={mfgDate} onChange={(e) => setMfgDate(e.target.value)} />
            </Field>
            <Field label="Best Before (optional)">
              <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Amount Paid Now (${settings.currency})`} hint={`PO Total: ${formatCurrency(quantity * unitCost, settings)}`}>
              <Input type="number" min={0} step="0.01" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} />
            </Field>
            <Field label="Payment Method">
              <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Mobile Wallet">Mobile Wallet</option>
              </Select>
            </Field>
          </div>
          <Field label="Notes">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Purchase'}</Button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(receiveTarget)}
        title={`Confirm Goods Received — ${receiveTarget?.poNumber || ''}`}
        subtitle="Creates inventory batches for every line item."
        onClose={() => setReceiveTarget(null)}
        width="max-w-md"
      >
        <form onSubmit={handleReceive} className="space-y-4">
          <Field label="Supplier Invoice Number">
            <Input value={receiveInv} onChange={(e) => setReceiveInv(e.target.value)} placeholder="e.g. NIP-INV-4410" required />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setReceiveTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Updating...' : 'Confirm & Stock In'}</Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}

export function ExpensesView({
  expenses,
  settings,
  autoOpenNew,
  onClearAutoOpen,
  onRefresh,
  onToast,
}: {
  expenses: ExpenseRecord[];
  settings: ShopSettings;
  autoOpenNew?: boolean;
  onClearAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    date: todayIso(),
    category: 'Rent' as ExpenseCategory,
    amount: 0,
    paymentMethod: 'Bank Transfer' as PaymentMethod,
    paidTo: '',
    notes: '',
  });

  React.useEffect(() => {
    if (autoOpenNew) {
      setDrawerOpen(true);
      onClearAutoOpen?.();
    }
  }, [autoOpenNew]);

  const totalExpenses = useMemo(() => expenses.reduce((a, e) => a + e.amount, 0), [expenses]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createExpense(form);
      onToast('success', `Recorded ${form.category} expense.`);
      await onRefresh();
      setDrawerOpen(false);
      setForm({ date: todayIso(), category: 'Rent', amount: 0, paymentMethod: 'Bank Transfer', paidTo: '', notes: '' });
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to record expense.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Expenses & Overhead Ledger"
        description={`Track rent, utilities, salaries, transport, and shop maintenance. Total recorded: ${formatCurrency(totalExpenses, settings)}.`}
        actions={
          <Button variant="primary" size="sm" onClick={() => setDrawerOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Record Expense
          </Button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Paid To / Vendor</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium">Notes</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((ex) => (
                <tr key={ex.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{ex.id}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{formatDate(ex.date)}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{ex.category}</td>
                  <td className="py-3 px-4 text-slate-700">{ex.paidTo}</td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{ex.paymentMethod}</td>
                  <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{ex.notes || '—'}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatCurrency(ex.amount, settings)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteExpense(ex.id);
                          await onRefresh();
                          onToast('success', 'Expense deleted.');
                        } catch (err) {
                          onToast('error', err instanceof Error ? err.message : 'Unable to delete.');
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer open={drawerOpen} title="Record Shop Expense" onClose={() => setDrawerOpen(false)} width="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </Field>
            <Field label="Category">
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Paid To / Vendor">
            <Input value={form.paidTo} onChange={(e) => setForm({ ...form, paidTo: e.target.value })} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Amount (${settings.currency})`}>
              <Input type="number" min={1} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
            </Field>
            <Field label="Payment Method">
              <Select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })}>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Mobile Wallet">Mobile Wallet</option>
              </Select>
            </Field>
          </div>
          <Field label="Notes">
            <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Record Expense'}</Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}

export function SettlementsView({
  settlements,
  expenses,
  customers,
  suppliers,
  settings,
  role,
  onRefresh,
  onToast,
}: {
  settlements: SettlementRecord[];
  expenses: ExpenseRecord[];
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  settings: ShopSettings;
  role: UserRole;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | SettlementRecord['type']>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [type, setType] = useState<SettlementRecord['type']>('Customer Receipt');
  const [partyId, setPartyId] = useState(customers[0]?.id || '');
  const [referenceId, setReferenceId] = useState('');
  const [amount, setAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank Transfer');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const inflow = settlements.filter((s) => s.type === 'Customer Receipt').reduce((a, s) => a + s.amount, 0);
  const supplierOut = settlements.filter((s) => s.type === 'Supplier Payment').reduce((a, s) => a + s.amount, 0);
  const expenseOut = expenses.reduce((a, e) => a + e.amount, 0);
  const netCash = inflow - supplierOut - expenseOut;

  const filtered = settlements.filter((s) => filter === 'all' || s.type === filter);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createSettlement({
        date: todayIso(),
        type,
        partyId,
        referenceId,
        amount,
        paymentMethod,
        notes,
      });
      onToast('success', `${type} recorded.`);
      await onRefresh();
      setDrawerOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to record settlement.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Settlement Ledger & Cash Flow"
        description="Unified customer payment receipts, supplier payouts, and net cash position."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setType('Customer Receipt');
              setPartyId(customers.find((c) => c.outstandingBalance > 0)?.id || customers[0]?.id || '');
              setAmount(0);
              setReferenceId('');
              setNotes('');
              setDrawerOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Record Payment
          </Button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Customer Receipts (Inflow)</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700">
            {formatCurrency(inflow, settings)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Supplier Payouts + Expenses (Outflow)</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {formatCurrency(supplierOut + expenseOut, settings)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Net Cash Flow</p>
          <p className={`mt-1 text-xl font-semibold font-mono tabular-nums ${netCash >= 0 ? 'text-slate-900' : 'text-red-700'}`}>
            {formatCurrency(netCash, settings)}
          </p>
        </div>
      </div>

      <SegmentedTabs
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All Entries', count: settlements.length },
          { value: 'Customer Receipt', label: 'Customer Receipts', count: settlements.filter((s) => s.type === 'Customer Receipt').length },
          { value: 'Supplier Payment', label: 'Supplier Payments', count: settlements.filter((s) => s.type === 'Supplier Payment').length },
        ]}
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Party</th>
                <th className="py-3 px-4 font-medium">Reference</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{s.id}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{formatDate(s.date)}</td>
                  <td className="py-3 px-4">
                    <StatusLabel tone={s.type === 'Customer Receipt' ? 'positive' : 'warning'}>
                      {s.type}
                    </StatusLabel>
                  </td>
                  <td className="py-3 px-4 text-slate-900 font-medium">{s.partyName}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">{s.referenceId || '—'}</td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{s.paymentMethod}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatCurrency(s.amount, settings)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer open={drawerOpen} title="Record Settlement Payment" onClose={() => setDrawerOpen(false)} width="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Settlement Type">
            <Select
              value={type}
              onChange={(e) => {
                const next = e.target.value as SettlementRecord['type'];
                setType(next);
                setPartyId(next === 'Customer Receipt' ? customers[0]?.id || '' : suppliers[0]?.id || '');
              }}
            >
              <option value="Customer Receipt">Customer Receipt (Inflow)</option>
              {role === 'Admin' && <option value="Supplier Payment">Supplier Payment (Outflow)</option>}
            </Select>
          </Field>
          <Field label={type === 'Customer Receipt' ? 'Customer' : 'Supplier'}>
            <Select value={partyId} onChange={(e) => setPartyId(e.target.value)}>
              {type === 'Customer Receipt'
                ? customers.map((c) => <option key={c.id} value={c.id}>{c.name} (Due: {formatCurrency(c.outstandingBalance, settings)})</option>)
                : suppliers.map((s) => <option key={s.id} value={s.id}>{s.companyName} (Due: {formatCurrency(s.outstandingBalance, settings)})</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Amount (${settings.currency})`}>
              <Input type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} required />
            </Field>
            <Field label="Method">
              <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Mobile Wallet">Mobile Wallet</option>
              </Select>
            </Field>
          </div>
          <Field label="Reference (Invoice # / PO #)">
            <Input value={referenceId} onChange={(e) => setReferenceId(e.target.value)} />
          </Field>
          <Field label="Notes">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Payment'}</Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}

export function ReturnsView({
  returns,
  sales,
  purchases,
  items,
  batches,
  customers,
  suppliers,
  settings,
  onRefresh,
  onToast,
}: {
  returns: ReturnRecord[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  items: ItemRecord[];
  batches: BatchRecord[];
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  settings: ShopSettings;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState<ReturnRecord['type']>('Sale Return');
  const [partyId, setPartyId] = useState(customers[0]?.id || '');
  const [referenceId, setReferenceId] = useState(sales[0]?.invoiceNumber || '');
  const [itemId, setItemId] = useState(items[0]?.id || '');
  const [batchId, setBatchId] = useState(batches[0]?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(items[0]?.sellingPrice || 0);
  const [refundMethod, setRefundMethod] = useState<ReturnRecord['refundMethod']>('Cash');
  const [reason, setReason] = useState('');

  const itemBatches = batches.filter((b) => b.itemId === itemId);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createReturn({
        date: todayIso(),
        type,
        referenceId,
        partyId,
        items: [{ itemId, batchId, quantity, unitPrice }],
        refundMethod,
        reason,
      });
      onToast('success', `${type} processed and batch inventory updated.`);
      await onRefresh();
      setDrawerOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to process return.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Returns & Reversals"
        description="Process customer sale returns (restock batch & issue refund/credit) and supplier purchase returns (deduct batch & adjust payable)."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const firstItem = items[0];
              setItemId(firstItem?.id || '');
              setBatchId(batches.find((b) => b.itemId === firstItem?.id)?.id || '');
              setUnitPrice(firstItem?.sellingPrice || 0);
              setPartyId(customers[0]?.id || '');
              setReferenceId(sales[0]?.invoiceNumber || '');
              setReason('');
              setDrawerOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Process Return
          </Button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">Return #</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Party &amp; Ref</th>
                <th className="py-3 px-4 font-medium">Items / Batch</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {returns.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">{r.returnNumber}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{formatDate(r.date)}</td>
                  <td className="py-3 px-4">
                    <StatusLabel tone={r.type === 'Sale Return' ? 'warning' : 'neutral'}>{r.type}</StatusLabel>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{r.partyName}</p>
                    <p className="text-[11px] font-mono text-slate-400">Ref: {r.referenceNumber}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {r.items.map((l, idx) => (
                      <span key={idx} className="block">
                        {l.quantity} × {l.brandName} {l.itemName} (<span className="font-mono">{l.batchNumber}</span>)
                      </span>
                    ))}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{r.refundMethod}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatCurrency(r.totalAmount, settings)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer open={drawerOpen} title="Process Return / Reversal" onClose={() => setDrawerOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Return Type">
            <Select
              value={type}
              onChange={(e) => {
                const next = e.target.value as ReturnRecord['type'];
                setType(next);
                if (next === 'Sale Return') {
                  setPartyId(customers[0]?.id || '');
                  setReferenceId(sales[0]?.invoiceNumber || '');
                  setRefundMethod('Cash');
                } else {
                  setPartyId(suppliers[0]?.id || '');
                  setReferenceId(purchases[0]?.poNumber || '');
                  setRefundMethod('Account Credit');
                }
              }}
            >
              <option value="Sale Return">Customer Sale Return (Restock Batch)</option>
              <option value="Purchase Return">Supplier Purchase Return (Deduct Batch)</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={type === 'Sale Return' ? 'Customer' : 'Supplier'}>
              <Select value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                {type === 'Sale Return'
                  ? customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)
                  : suppliers.map((s) => <option key={s.id} value={s.id}>{s.companyName}</option>)}
              </Select>
            </Field>
            <Field label={type === 'Sale Return' ? 'Invoice #' : 'PO #'}>
              <Input value={referenceId} onChange={(e) => setReferenceId(e.target.value)} required />
            </Field>
          </div>
          <Field label="Item">
            <Select
              value={itemId}
              onChange={(e) => {
                const nextId = e.target.value;
                setItemId(nextId);
                const chosen = items.find((i) => i.id === nextId);
                const firstBatch = batches.find((b) => b.itemId === nextId);
                setBatchId(firstBatch?.id || '');
                if (chosen) setUnitPrice(type === 'Sale Return' ? chosen.sellingPrice : chosen.purchasePrice);
              }}
            >
              {items.map((i) => <option key={i.id} value={i.id}>{i.brandName} — {i.name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Batch">
              <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                {itemBatches.map((b) => <option key={b.id} value={b.id}>{b.batchNumber} ({b.remainingQuantity})</option>)}
              </Select>
            </Field>
            <Field label="Quantity">
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} required />
            </Field>
            <Field label={`Unit Price (${settings.currency})`}>
              <Input type="number" min={0} step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} required />
            </Field>
          </div>
          <Field label="Refund / Credit Method">
            <Select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as ReturnRecord['refundMethod'])}>
              <option value="Cash">Cash</option>
              <option value="Account Credit">Account Credit</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Card</option>
              <option value="Mobile Wallet">Mobile Wallet</option>
            </Select>
          </Field>
          <Field label="Reason for Return">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Unused items / damaged packaging" required />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Processing...' : 'Confirm Return'}</Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
