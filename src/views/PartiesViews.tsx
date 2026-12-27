import React, { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Banknote } from 'lucide-react';
import { api } from '../lib/api';
import type {
  CustomerRecord,
  CustomerType,
  PaymentMethod,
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
  Textarea,
} from '../components/ui/Primitives';

export function CustomersView({
  customers,
  settings,
  role,
  autoOpenNew,
  onClearAutoOpen,
  onRefresh,
  onToast,
}: {
  customers: CustomerRecord[];
  settings: ShopSettings;
  role: UserRole;
  autoOpenNew?: boolean;
  onClearAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CustomerType>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [payTarget, setPayTarget] = useState<CustomerRecord | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payRef, setPayRef] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    dateOfBirth: '',
    gender: 'Not Specified' as CustomerRecord['gender'],
    customerType: 'Regular' as CustomerType,
    notes: '',
  });

  React.useEffect(() => {
    if (autoOpenNew) {
      openCreate();
      onClearAutoOpen?.();
    }
  }, [autoOpenNew]);

  function openCreate() {
    setEditing(null);
    setForm({
      name: '',
      phone: '',
      email: '',
      address: '',
      dateOfBirth: '',
      gender: 'Not Specified',
      customerType: 'Regular',
      notes: '',
    });
    setDrawerOpen(true);
  }

  function openEdit(c: CustomerRecord) {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: c.address,
      dateOfBirth: c.dateOfBirth,
      gender: c.gender,
      customerType: c.customerType,
      notes: c.notes,
    });
    setDrawerOpen(true);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (typeFilter !== 'all' && c.customerType !== typeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [customers, search, typeFilter]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateCustomer(editing.id, form);
        onToast('success', `Updated customer ${form.name}.`);
      } else {
        await api.createCustomer(form);
        onToast('success', `Added customer ${form.name}.`);
      }
      await onRefresh();
      setDrawerOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReceivePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      await api.createSettlement({
        date: todayIso(),
        type: 'Customer Receipt',
        partyId: payTarget.id,
        referenceId: payRef,
        amount: payAmount,
        paymentMethod: payMethod,
        notes: `Received against account balance`,
      });
      onToast('success', `Recorded ${formatCurrency(payAmount, settings)} receipt from ${payTarget.name}.`);
      await onRefresh();
      setPayTarget(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Customer Management"
        description="Track contractor, VIP, regular, and walk-in accounts with purchase totals and outstanding credit balances."
        actions={
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" />
            Add Customer
          </Button>
        }
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedTabs
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: 'all', label: 'All', count: customers.length },
            { value: 'Corporate', label: 'Corporate' },
            { value: 'VIP', label: 'VIP' },
            { value: 'Regular', label: 'Regular' },
            { value: 'Walk-In', label: 'Walk-In' },
          ]}
        />
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, ID..."
            className="pl-9 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Contact</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium text-right">Total Purchases</th>
                <th className="py-3 px-4 font-medium text-right">Total Paid</th>
                <th className="py-3 px-4 font-medium text-right">Outstanding</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{c.name}</p>
                    <p className="text-[11px] font-mono text-slate-400">{c.id}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <p className="font-mono">{c.phone || '—'}</p>
                    <p className="text-[11px] text-slate-400 truncate max-w-xs">{c.email || c.address}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{c.customerType}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatCurrency(c.totalPurchases, settings)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatCurrency(c.totalPaid, settings)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <StatusLabel tone={c.outstandingBalance > 0 ? 'warning' : 'positive'}>
                      {formatCurrency(c.outstandingBalance, settings)}
                    </StatusLabel>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {c.outstandingBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget(c);
                            setPayAmount(c.outstandingBalance);
                            setPayRef('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                        >
                          <Banknote className="w-3 h-3" />
                          Receive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                        title="Edit customer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {role === 'Admin' && c.id !== 'CUS-WALK' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.deleteCustomer(c.id);
                              await onRefresh();
                              onToast('success', `Deleted customer ${c.name}.`);
                            } catch (err) {
                              onToast('error', err instanceof Error ? err.message : 'Unable to delete.');
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 rounded cursor-pointer"
                          title="Delete customer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer
        open={drawerOpen}
        title={editing ? `Edit Customer — ${editing.id}` : 'Add Customer'}
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Customer / Company Name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone Number">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
          </div>
          <Field label="Address">
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Customer Type">
              <Select
                value={form.customerType}
                onChange={(e) => setForm({ ...form, customerType: e.target.value as CustomerType })}
              >
                <option value="Walk-In">Walk-In</option>
                <option value="Regular">Regular</option>
                <option value="VIP">VIP</option>
                <option value="Corporate">Corporate</option>
              </Select>
            </Field>
            <Field label="Gender">
              <Select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as CustomerRecord['gender'] })}
              >
                <option value="Not Specified">Not Specified</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </Field>
            <Field label="Date of Birth">
              <Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Customer'}</Button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(payTarget)}
        title={`Receive Payment — ${payTarget?.name || ''}`}
        subtitle={`Outstanding balance: ${formatCurrency(payTarget?.outstandingBalance, settings)}`}
        onClose={() => setPayTarget(null)}
        width="max-w-md"
      >
        <form onSubmit={handleReceivePayment} className="space-y-4">
          <Field label={`Amount Received (${settings.currency})`}>
            <Input type="number" min={1} step="0.01" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} required />
          </Field>
          <Field label="Payment Method">
            <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Mobile Wallet">Mobile Wallet</option>
            </Select>
          </Field>
          <Field label="Invoice Reference (optional)">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="e.g. INV-2026-1041" />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Record Receipt'}</Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}

export function SuppliersView({
  suppliers,
  settings,
  autoOpenNew,
  onClearAutoOpen,
  onRefresh,
  onToast,
}: {
  suppliers: SupplierRecord[];
  settings: ShopSettings;
  autoOpenNew?: boolean;
  onClearAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [payTarget, setPayTarget] = useState<SupplierRecord | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    taxNumber: '',
  });

  React.useEffect(() => {
    if (autoOpenNew) {
      openCreate();
      onClearAutoOpen?.();
    }
  }, [autoOpenNew]);

  function openCreate() {
    setEditing(null);
    setForm({ companyName: '', contactPerson: '', phone: '', email: '', address: '', taxNumber: '' });
    setDrawerOpen(true);
  }

  function openEdit(s: SupplierRecord) {
    setEditing(s);
    setForm({
      companyName: s.companyName,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      address: s.address,
      taxNumber: s.taxNumber,
    });
    setDrawerOpen(true);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        s.companyName.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.taxNumber.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateSupplier(editing.id, form);
        onToast('success', `Updated supplier ${form.companyName}.`);
      } else {
        await api.createSupplier(form);
        onToast('success', `Added supplier ${form.companyName}.`);
      }
      await onRefresh();
      setDrawerOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save supplier.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePayout(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      await api.createSettlement({
        date: todayIso(),
        type: 'Supplier Payment',
        partyId: payTarget.id,
        referenceId: payRef,
        amount: payAmount,
        paymentMethod: payMethod,
        notes: `Supplier payable settlement`,
      });
      onToast('success', `Paid ${formatCurrency(payAmount, settings)} to ${payTarget.companyName}.`);
      await onRefresh();
      setPayTarget(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Payout failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Suppliers & Payables"
        description="Manage hardware manufacturers, distributors, tax/NTN numbers, and outstanding vendor payables."
        actions={
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" />
            Add Supplier
          </Button>
        }
      />

      <div className="flex justify-end">
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, contact, NTN..."
            className="pl-9 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">Company / ID</th>
                <th className="py-3 px-4 font-medium">Contact</th>
                <th className="py-3 px-4 font-medium">NTN / Tax #</th>
                <th className="py-3 px-4 font-medium">Created</th>
                <th className="py-3 px-4 font-medium text-right">Purchases</th>
                <th className="py-3 px-4 font-medium text-right">Paid</th>
                <th className="py-3 px-4 font-medium text-right">Payable</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{s.companyName}</p>
                    <p className="text-[11px] font-mono text-slate-400">{s.id}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <p>{s.contactPerson || '—'}</p>
                    <p className="text-[11px] font-mono text-slate-400">{s.phone}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{s.taxNumber || '—'}</td>
                  <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{formatDate(s.createdAt)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatCurrency(s.totalPurchases, settings)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatCurrency(s.totalPaid, settings)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <StatusLabel tone={s.outstandingBalance > 0 ? 'warning' : 'positive'}>
                      {formatCurrency(s.outstandingBalance, settings)}
                    </StatusLabel>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {s.outstandingBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget(s);
                            setPayAmount(s.outstandingBalance);
                            setPayRef('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                        >
                          <Banknote className="w-3 h-3" />
                          Pay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.deleteSupplier(s.id);
                            await onRefresh();
                            onToast('success', `Deleted supplier ${s.companyName}.`);
                          } catch (err) {
                            onToast('error', err instanceof Error ? err.message : 'Delete failed.');
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer
        open={drawerOpen}
        title={editing ? `Edit Supplier — ${editing.id}` : 'Add Supplier'}
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Company Name">
            <Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Contact Person">
              <Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Email">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="NTN / Tax Number">
              <Input value={form.taxNumber} onChange={(e) => setForm({ ...form, taxNumber: e.target.value })} />
            </Field>
          </div>
          <Field label="Address">
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Supplier'}</Button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(payTarget)}
        title={`Pay Supplier — ${payTarget?.companyName || ''}`}
        subtitle={`Outstanding payable: ${formatCurrency(payTarget?.outstandingBalance, settings)}`}
        onClose={() => setPayTarget(null)}
        width="max-w-md"
      >
        <form onSubmit={handlePayout} className="space-y-4">
          <Field label={`Amount Paid (${settings.currency})`}>
            <Input type="number" min={1} step="0.01" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} required />
          </Field>
          <Field label="Payment Method">
            <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Mobile Wallet">Mobile Wallet</option>
            </Select>
          </Field>
          <Field label="PO Reference (optional)">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="e.g. PO-2026-0092" />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Record Payout'}</Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
