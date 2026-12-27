import React, { useMemo, useState } from 'react';
import { Plus, Search, RefreshCw, Database, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import type {
  AuditLogRecord,
  SheetsStatus,
  ShopSettings,
  StaffUser,
  UserRole,
} from '../types';
import { formatDateTime } from '../utils/format';
import {
  Button,
  Drawer,
  Field,
  Input,
  SectionHeader,
  Select,
  StatusLabel,
  Textarea,
} from '../components/ui/Primitives';

export function StaffView({
  staff,
  onRefresh,
  onToast,
}: {
  staff: StaffUser[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Cashier');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createStaff({ name, email, role, password });
      onToast('success', `Created ${role} account for ${name}.`);
      await onRefresh();
      setDrawerOpen(false);
      setName('');
      setEmail('');
      setPassword('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to add staff.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(user: StaffUser) {
    try {
      await api.updateStaff(user.id, { active: !user.active });
      onToast('success', `${user.name} is now ${!user.active ? 'active' : 'disabled'}.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update staff.');
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Staff & Role Permissions"
        description="Cashiers operate POS billing, view catalog/stock, and record customer receipts. Admins have full access."
        actions={
          <Button variant="primary" size="sm" onClick={() => setDrawerOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Add Staff User
          </Button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
              <th className="py-3 px-4 font-medium">Name</th>
              <th className="py-3 px-4 font-medium">Email</th>
              <th className="py-3 px-4 font-medium">Role</th>
              <th className="py-3 px-4 font-medium">Last Login</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                <td className="py-3 px-4 font-mono text-slate-600">{u.email}</td>
                <td className="py-3 px-4 font-medium text-slate-800">{u.role}</td>
                <td className="py-3 px-4 font-mono text-slate-500">{formatDateTime(u.lastLoginAt)}</td>
                <td className="py-3 px-4">
                  <StatusLabel tone={u.active ? 'positive' : 'danger'}>
                    {u.active ? 'Active' : 'Disabled'}
                  </StatusLabel>
                </td>
                <td className="py-3 px-4 text-right">
                  <Button variant="secondary" size="sm" onClick={() => toggleActive(u)}>
                    {u.active ? 'Disable' : 'Activate'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Drawer open={drawerOpen} title="Add Staff User" onClose={() => setDrawerOpen(false)} width="max-w-md">
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Full Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Email Address">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Role">
            <Select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              <option value="Cashier">Cashier (POS, Stock View, Customers)</option>
              <option value="Admin">Admin (Full ERP Access)</option>
            </Select>
          </Field>
          <Field label="Temporary Password" hint="Stored as a salted scrypt hash on the server.">
            <Input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Creating...' : 'Create User'}</Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}

export function AuditLogView({ logs }: { logs: AuditLogRecord[] }) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter(
      (l) =>
        !q ||
        l.action.toLowerCase().includes(q) ||
        l.entity.toLowerCase().includes(q) ||
        l.userName.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
    );
  }, [logs, search]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Activity Audit Log"
        description="Chronological record of sales, returns, batch stock adjustments, purchases, deletions, and settings edits."
      />
      <div className="flex justify-end">
        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, user, entity..."
            className="pl-9 py-1.5 text-xs"
          />
        </div>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium">User / Role</th>
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium">Entity</th>
                <th className="py-3 px-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="font-medium text-slate-900">{l.userName}</span>
                    <span className="text-slate-400 ml-1">· {l.userRole}</span>
                  </td>
                  <td className="py-3 px-4 font-mono font-medium text-amber-800 whitespace-nowrap">{l.action}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{l.entity}</td>
                  <td className="py-3 px-4 text-slate-700">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SettingsView({
  settings,
  sheetsStatus,
  onRefresh,
  onToast,
}: {
  settings: ShopSettings;
  sheetsStatus: SheetsStatus;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings(form);
      await onRefresh();
      onToast('success', 'Shop profile and receipt settings saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleInitSheets() {
    setSheetBusy(true);
    try {
      const res = await api.initSheets();
      await onRefresh();
      onToast('success', `Google Sheets initialized (${res.created.length} tabs created, ${res.existing.length} already existed).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to initialize workbook.');
    } finally {
      setSheetBusy(false);
    }
  }

  async function handleSyncSheets() {
    setSheetBusy(true);
    try {
      await api.syncSheets();
      await onRefresh();
      onToast('success', 'Reloaded latest data from Google Sheets.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSheetBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings & Google Sheets Connection"
        description="Configure shop identity, invoice/receipt header & footer, currency (LKR default), and server-side Google Service Account database."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
            Hardware Shop Profile
          </h2>
          <Field label="Shop Name">
            <Input value={form.shopName} onChange={(e) => setForm({ ...form, shopName: e.target.value })} required />
          </Field>
          <Field label="Address">
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Tax ID / TIN">
              <Input value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} />
            </Field>
            <Field label="Currency Code">
              <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Currency Symbol">
              <Input value={form.currencySymbol} onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })} />
            </Field>
          </div>
          <Field label="Default Invoice Tax Rate (%)">
            <Input
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={form.defaultTaxRate}
              onChange={(e) => setForm({ ...form, defaultTaxRate: Number(e.target.value) })}
            />
          </Field>
          <Field label="Receipt Header Note">
            <Input value={form.receiptHeader} onChange={(e) => setForm({ ...form, receiptHeader: e.target.value })} />
          </Field>
          <Field label="Receipt Footer Note">
            <Textarea rows={3} value={form.receiptFooter} onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })} />
          </Field>
          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <Database className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">Google Sheets Database</h2>
          </div>

          <div className="text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500">Active Storage Mode</span>
              <StatusLabel tone={sheetsStatus.mode === 'google_sheets' ? 'positive' : 'warning'}>
                {sheetsStatus.mode === 'google_sheets' ? 'Google Sheets Live' : 'Demo Sample Fallback'}
              </StatusLabel>
            </div>
            {sheetsStatus.sheetIdMasked && (
              <div className="flex justify-between">
                <span className="text-slate-500">Sheet ID</span>
                <span className="font-mono text-slate-800">{sheetsStatus.sheetIdMasked}</span>
              </div>
            )}
            {sheetsStatus.clientEmailMasked && (
              <div className="flex justify-between">
                <span className="text-slate-500">Service Account</span>
                <span className="font-mono text-slate-800">{sheetsStatus.clientEmailMasked}</span>
              </div>
            )}
          </div>

          {!sheetsStatus.configured ? (
            sheetsStatus.missingVars.length > 0 ? (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2 text-slate-600">
                <p className="font-semibold text-slate-800">Environment secrets required to connect live Google Sheets:</p>
                <ul className="font-mono text-[11px] space-y-1 text-slate-700 list-disc pl-4">
                  {sheetsStatus.missingVars.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
                <p className="pt-1 leading-relaxed">
                  Add these four secrets in your deployment environment and share your Google Sheet with the Service Account email as <strong>Editor</strong>. Credentials remain strictly on the server.
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-1.5 text-amber-900">
                <p className="font-semibold">All four environment variables are set, but the private key could not be decoded.</p>
                <p className="leading-relaxed">
                  Copy the exact <span className="font-mono">private_key</span> string from your Google Service Account JSON file (including the BEGIN and END header lines), update <span className="font-mono">GOOGLE_PRIVATE_KEY</span> in Secrets, and reload.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                <span>Service Account credentials detected on the server. Click below to create the 12 ERP workbook tabs or sync changes.</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={handleInitSheets} disabled={sheetBusy}>
                  Initialize Workbook Tabs
                </Button>
                <Button variant="secondary" size="sm" onClick={handleSyncSheets} disabled={sheetBusy}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync from Sheets
                </Button>
              </div>
            </div>
          )}

          {sheetsStatus.lastError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {sheetsStatus.lastError}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700 mb-1">Managed Workbook Tabs (12)</p>
            <p className="font-mono leading-relaxed">
              Settings · Staff · Items · Batches · Customers · Suppliers · Sales · Purchases · Expenses · Settlements · Returns · AuditLogs
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
