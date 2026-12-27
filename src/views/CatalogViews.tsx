import React, { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, SlidersHorizontal } from 'lucide-react';
import { api } from '../lib/api';
import type {
  BatchRecord,
  ItemRecord,
  ShopSettings,
  SupplierRecord,
  UserRole,
} from '../types';
import { formatCurrency, formatDate, todayIso } from '../utils/format';
import {
  Button,
  Drawer,
  EmptyState,
  Field,
  Input,
  SectionHeader,
  SegmentedTabs,
  Select,
  StatusLabel,
} from '../components/ui/Primitives';

const HARDWARE_CATEGORIES = [
  'PVC Pipes & Fittings',
  'Cement & Aggregates',
  'Paints & Coatings',
  'Steel & Reinforcement',
  'Adhesives & Waterproofing',
  'Electrical',
  'Plumbing',
  'Fasteners & Nails',
  'Hand Tools',
  'Power Tools',
];

export function ItemsView({
  items,
  suppliers,
  settings,
  role,
  autoOpenNew,
  onClearAutoOpen,
  onRefresh,
  onToast,
}: {
  items: ItemRecord[];
  suppliers: SupplierRecord[];
  settings: ShopSettings;
  role: UserRole;
  autoOpenNew?: boolean;
  onClearAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState<'all' | 'In Stock' | 'Low Stock' | 'Out of Stock'>('all');
  const [drawerOpen, setDrawerOpen] = useState(Boolean(autoOpenNew));
  const [editing, setEditing] = useState<ItemRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    sku: '',
    category: HARDWARE_CATEGORIES[0],
    name: '',
    brandName: '',
    manufacturer: '',
    unit: 'Piece',
    purchasePrice: 0,
    sellingPrice: 0,
    minStockThreshold: 10,
    preferredSupplierId: suppliers[0]?.id || '',
    hasShelfLife: false,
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
      sku: '',
      category: HARDWARE_CATEGORIES[0],
      name: '',
      brandName: '',
      manufacturer: '',
      unit: 'Length',
      purchasePrice: 0,
      sellingPrice: 0,
      minStockThreshold: 15,
      preferredSupplierId: suppliers[0]?.id || '',
      hasShelfLife: false,
    });
    setDrawerOpen(true);
  }

  function openEdit(item: ItemRecord) {
    setEditing(item);
    setForm({
      sku: item.sku,
      category: item.category,
      name: item.name,
      brandName: item.brandName,
      manufacturer: item.manufacturer,
      unit: item.unit,
      purchasePrice: item.purchasePrice,
      sellingPrice: item.sellingPrice,
      minStockThreshold: item.minStockThreshold,
      preferredSupplierId: item.preferredSupplierId,
      hasShelfLife: item.hasShelfLife,
    });
    setDrawerOpen(true);
  }

  const categories = useMemo(
    () => ['All', ...new Set(items.map((i) => i.category))],
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (stockFilter !== 'all' && item.stockStatus !== stockFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.brandName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.manufacturer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, stockFilter]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateItem(editing.id, form);
        onToast('success', `Updated ${form.brandName} — ${form.name}.`);
      } else {
        await api.createItem(form);
        onToast('success', `Added ${form.brandName} — ${form.name}.`);
      }
      await onRefresh();
      setDrawerOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: ItemRecord) {
    try {
      await api.deleteItem(item.id);
      onToast('success', `Deleted ${item.name}.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to delete item.');
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Items & Multi-Brand Catalog"
        description="Manage construction materials with separate brand variants (e.g., S-LON, National, Anton PVC pipes), pricing, and alert thresholds."
        actions={
          role === 'Admin' && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" />
              Add Item
            </Button>
          )
        }
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedTabs
          value={stockFilter}
          onChange={setStockFilter}
          options={[
            { value: 'all', label: 'All Items', count: items.length },
            { value: 'In Stock', label: 'In Stock', count: items.filter((i) => i.stockStatus === 'In Stock').length },
            { value: 'Low Stock', label: 'Low Stock', count: items.filter((i) => i.stockStatus === 'Low Stock').length },
            { value: 'Out of Stock', label: 'Out of Stock', count: items.filter((i) => i.stockStatus === 'Out of Stock').length },
          ]}
        />
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item, brand, SKU..."
              className="pl-9 py-1.5 text-xs"
            />
          </div>
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-44 py-1.5 text-xs"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching catalog items"
          description="Try adjusting your filters or add a new construction item variant."
          action={
            role === 'Admin' && (
              <Button variant="primary" size="sm" onClick={openCreate}>
                Add First Item
              </Button>
            )
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <th className="py-3 px-4 font-medium">SKU / ID</th>
                  <th className="py-3 px-4 font-medium">Item &amp; Brand</th>
                  <th className="py-3 px-4 font-medium">Supplier</th>
                  <th className="py-3 px-4 font-medium text-right">Purchase</th>
                  <th className="py-3 px-4 font-medium text-right">Selling</th>
                  <th className="py-3 px-4 font-medium text-right">Stock</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  {role === 'Admin' && <th className="py-3 px-4 font-medium text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{item.sku}</span>
                      <span className="block text-[10px] text-slate-400">{item.id}</span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.brandName} · {item.manufacturer || 'Generic'} · {item.category}
                        {item.hasShelfLife ? ' · Shelf-life tracked' : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {item.preferredSupplierName || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatCurrency(item.purchasePrice, settings)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.sellingPrice, settings)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{item.totalStock ?? 0}</span>{' '}
                      <span className="text-slate-400">{item.unit}</span>
                      <span className="block text-[10px] text-slate-400">
                        Min: {item.minStockThreshold}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={
                          item.stockStatus === 'Out of Stock'
                            ? 'danger'
                            : item.stockStatus === 'Low Stock'
                            ? 'warning'
                            : 'positive'
                        }
                      >
                        {item.stockStatus || 'In Stock'}
                      </StatusLabel>
                    </td>
                    {role === 'Admin' && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            title="Edit item"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="p-1.5 rounded text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            title="Delete item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Drawer
        open={drawerOpen}
        title={editing ? `Edit Item — ${editing.sku}` : 'Add Construction Item'}
        subtitle="Create a brand-specific SKU (e.g., S-LON vs National PVC pipe)."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU Code">
              <Input
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="PVC-SLON-32"
                required
              />
            </Field>
            <Field label="Category">
              <Select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {HARDWARE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Item Name">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder='PVC Pipe 1.25" (32mm) Class 1000 — 4m'
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Brand Name">
              <Input
                value={form.brandName}
                onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                placeholder="S-LON"
                required
              />
            </Field>
            <Field label="Manufacturer">
              <Input
                value={form.manufacturer}
                onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                placeholder="S-LON Lanka"
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label={`Purchase Price (${settings.currency})`}>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label={`Selling Price (${settings.currency})`}>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Unit">
              <Input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="Length / Bag"
                required
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Min Stock Alert Threshold">
              <Input
                type="number"
                min={0}
                value={form.minStockThreshold}
                onChange={(e) => setForm({ ...form, minStockThreshold: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Preferred Supplier">
              <Select
                value={form.preferredSupplierId}
                onChange={(e) => setForm({ ...form, preferredSupplierId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.companyName}</option>
                ))}
              </Select>
            </Field>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={form.hasShelfLife}
              onChange={(e) => setForm({ ...form, hasShelfLife: e.target.checked })}
              className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <span className="text-xs text-slate-700">
              <span className="font-medium text-slate-900 block">Track shelf-life / best-before date (FEFO)</span>
              Recommended for cement, paints, adhesives, waterproofing kits, and chemical sealants.
            </span>
          </label>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Item'}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}

export function BatchesView({
  batches,
  items,
  suppliers,
  settings,
  role,
  onRefresh,
  onToast,
}: {
  batches: BatchRecord[];
  items: ItemRecord[];
  suppliers: SupplierRecord[];
  settings: ShopSettings;
  role: UserRole;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | BatchRecord['status']>('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<BatchRecord | null>(null);
  const [adjustDelta, setAdjustDelta] = useState(0);
  const [adjustReason, setAdjustReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    itemId: items[0]?.id || '',
    batchNumber: '',
    supplierId: suppliers[0]?.id || '',
    purchaseDate: todayIso(),
    manufacturingDate: todayIso(),
    expiryDate: '',
    initialQuantity: 50,
    unitCost: items[0]?.purchasePrice || 0,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.batchNumber.toLowerCase().includes(q) ||
        b.itemName.toLowerCase().includes(q) ||
        b.brandName.toLowerCase().includes(q) ||
        b.supplierName.toLowerCase().includes(q)
      );
    });
  }, [batches, statusFilter, search]);

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createBatch(form);
      onToast('success', `Batch ${form.batchNumber} created.`);
      await onRefresh();
      setCreateOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to create batch.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    setSaving(true);
    try {
      await api.adjustBatch(adjustTarget.id, {
        delta: adjustDelta,
        reason: adjustReason,
      });
      onToast('success', `Adjusted stock for batch ${adjustTarget.batchNumber}.`);
      await onRefresh();
      setAdjustTarget(null);
      setAdjustDelta(0);
      setAdjustReason('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to adjust batch.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Batch Management & Shelf-Life Tracking"
        description="Track lot numbers, suppliers, manufacturing dates, optional best-before dates (FEFO), and remaining quantities."
        actions={
          role === 'Admin' && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setForm({
                  itemId: items[0]?.id || '',
                  batchNumber: `LOT-${Date.now().toString().slice(-4)}`,
                  supplierId: suppliers[0]?.id || '',
                  purchaseDate: todayIso(),
                  manufacturingDate: todayIso(),
                  expiryDate: '',
                  initialQuantity: 50,
                  unitCost: items[0]?.purchasePrice || 0,
                });
                setCreateOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Batch
            </Button>
          )
        }
      />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <SegmentedTabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All Batches', count: batches.length },
            { value: 'Active', label: 'Active', count: batches.filter((b) => b.status === 'Active').length },
            { value: 'Low Stock', label: 'Low Stock', count: batches.filter((b) => b.status === 'Low Stock').length },
            { value: 'Expiring Soon', label: 'Expiring Soon', count: batches.filter((b) => b.status === 'Expiring Soon').length },
            { value: 'Expired', label: 'Expired', count: batches.filter((b) => b.status === 'Expired').length },
            { value: 'Depleted', label: 'Depleted', count: batches.filter((b) => b.status === 'Depleted').length },
          ]}
        />
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search batch, item, supplier..."
            className="pl-9 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                <th className="py-3 px-4 font-medium">Batch / ID</th>
                <th className="py-3 px-4 font-medium">Item &amp; Brand</th>
                <th className="py-3 px-4 font-medium">Supplier</th>
                <th className="py-3 px-4 font-medium">Purchased / Mfg</th>
                <th className="py-3 px-4 font-medium">Best Before</th>
                <th className="py-3 px-4 font-medium text-right">Qty (Rem / Init)</th>
                <th className="py-3 px-4 font-medium text-right">Unit Cost</th>
                <th className="py-3 px-4 font-medium">Status</th>
                {role === 'Admin' && <th className="py-3 px-4 font-medium text-right">Adjust</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{b.batchNumber}</span>
                    <span className="block text-[10px] text-slate-400">{b.id}</span>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{b.itemName}</p>
                    <p className="text-[11px] text-slate-500">{b.brandName} · <span className="font-mono">{b.itemId}</span></p>
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{b.supplierName}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                    <p>{formatDate(b.purchaseDate)}</p>
                    <p className="text-slate-400">Mfg: {formatDate(b.manufacturingDate)}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] whitespace-nowrap">
                    {b.expiryDate ? formatDate(b.expiryDate) : <span className="text-slate-400">Non-perishable</span>}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{b.remainingQuantity}</span>
                    <span className="text-slate-400"> / {b.initialQuantity}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatCurrency(b.unitCost, settings)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel
                      tone={
                        b.status === 'Expired'
                          ? 'danger'
                          : b.status === 'Expiring Soon' || b.status === 'Low Stock'
                          ? 'warning'
                          : b.status === 'Depleted'
                          ? 'neutral'
                          : 'positive'
                      }
                    >
                      {b.status}
                    </StatusLabel>
                  </td>
                  {role === 'Admin' && (
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustTarget(b);
                          setAdjustDelta(0);
                          setAdjustReason('');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer
        open={createOpen}
        title="Add Inventory Batch"
        subtitle="Manually log an opening balance or incoming lot."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateBatch} className="space-y-4">
          <Field label="Item & Brand">
            <Select
              value={form.itemId}
              onChange={(e) => {
                const chosen = items.find((i) => i.id === e.target.value);
                setForm({
                  ...form,
                  itemId: e.target.value,
                  unitCost: chosen?.purchasePrice || form.unitCost,
                });
              }}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>{i.brandName} — {i.name}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Batch / Lot Number">
              <Input
                value={form.batchNumber}
                onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                required
              />
            </Field>
            <Field label="Supplier">
              <Select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.companyName}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Purchase Date">
              <Input
                type="date"
                value={form.purchaseDate}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                required
              />
            </Field>
            <Field label="Mfg Date">
              <Input
                type="date"
                value={form.manufacturingDate}
                onChange={(e) => setForm({ ...form, manufacturingDate: e.target.value })}
              />
            </Field>
            <Field label="Best Before (optional)">
              <Input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Initial Quantity">
              <Input
                type="number"
                min={1}
                value={form.initialQuantity}
                onChange={(e) => setForm({ ...form, initialQuantity: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label={`Unit Cost (${settings.currency})`}>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.unitCost}
                onChange={(e) => setForm({ ...form, unitCost: Number(e.target.value) })}
                required
              />
            </Field>
          </div>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Batch'}</Button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(adjustTarget)}
        title={`Adjust Stock — ${adjustTarget?.batchNumber || ''}`}
        subtitle={`${adjustTarget?.brandName || ''} · ${adjustTarget?.itemName || ''}`}
        onClose={() => setAdjustTarget(null)}
        width="max-w-md"
      >
        {adjustTarget && (
          <form onSubmit={handleAdjust} className="space-y-4">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between">
              <span className="text-slate-600">Current remaining quantity</span>
              <span className="font-mono font-semibold text-slate-900">{adjustTarget.remainingQuantity}</span>
            </div>
            <Field label="Adjustment Delta (+ add / - deduct)" hint="Example: -2 for damaged bags, +5 for stock recount.">
              <Input
                type="number"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(Number(e.target.value))}
                required
              />
            </Field>
            <Field label="Audit Reason">
              <Input
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Physical stock count variance / damaged goods"
                required
              />
            </Field>
            <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAdjustTarget(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={saving || adjustDelta === 0}>
                {saving ? 'Applying...' : 'Apply Adjustment'}
              </Button>
            </div>
          </form>
        )}
      </Drawer>
    </div>
  );
}
