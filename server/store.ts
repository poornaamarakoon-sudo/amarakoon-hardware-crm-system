import { makeId } from './auth';
import { createSeedSnapshot, type DataSnapshot, type StoredStaffUser } from './seedData';
import {
  ensureWorkbookTabs,
  getSheetsConfig,
  getSheetsStatus,
  readTabRows,
  replaceTabRows,
  setSheetsLastError,
  type SheetTabName,
} from './sheetsAdapter';
import type {
  AuditLogRecord,
  BatchRecord,
  BatchStatus,
  BootstrapPayload,
  CustomerRecord,
  DashboardSummary,
  ItemRecord,
  PurchaseRecord,
  ReturnRecord,
  SaleRecord,
  ShopSettings,
  StaffUser,
  SupplierRecord,
  UserRole,
} from '../src/types';

function daysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

class ErpStore {
  private data: DataSnapshot = createSeedSnapshot();
  private sheetsLoaded = false;
  private sheetsActive = false;
  private loadPromise: Promise<void> | null = null;

  private isSheetsMode(): boolean {
    return getSheetsConfig().configured;
  }

  async ensureLoaded(): Promise<void> {
    if (this.sheetsLoaded) return;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = (async () => {
      if (!this.isSheetsMode()) {
        const cfg = getSheetsConfig();
        if (cfg.keyError) setSheetsLastError(cfg.keyError);
        this.sheetsLoaded = true;
        this.sheetsActive = false;
        return;
      }
      try {
        await this.syncFromSheets(true);
        this.sheetsActive = true;
      } catch {
        // Fall back gracefully to in-memory construction dataset until credentials/sheet access are fixed
        this.sheetsLoaded = true;
        this.sheetsActive = false;
      } finally {
        this.loadPromise = null;
      }
    })();

    return this.loadPromise;
  }

  async syncFromSheets(allowAutoInit = true): Promise<void> {
    if (!this.isSheetsMode()) {
      this.sheetsLoaded = true;
      return;
    }

    try {
      const settingsRows = await readTabRows('Settings');
      const settingsMap = new Map<string, string>();
      settingsRows.forEach((r) => {
        if (r.key) settingsMap.set(r.key, r.value || '');
      });

      const baseSettings = createSeedSnapshot().settings;
      const settings: ShopSettings = {
        shopName: settingsMap.get('shopName') || baseSettings.shopName,
        address: settingsMap.get('address') || baseSettings.address,
        phone: settingsMap.get('phone') || baseSettings.phone,
        email: settingsMap.get('email') || baseSettings.email,
        taxId: settingsMap.get('taxId') || baseSettings.taxId,
        currency: settingsMap.get('currency') || baseSettings.currency,
        currencySymbol: settingsMap.get('currencySymbol') || baseSettings.currencySymbol,
        defaultTaxRate: toNum(settingsMap.get('defaultTaxRate'), baseSettings.defaultTaxRate),
        receiptHeader: settingsMap.get('receiptHeader') || baseSettings.receiptHeader,
        receiptFooter: settingsMap.get('receiptFooter') || baseSettings.receiptFooter,
        updatedAt: settingsMap.get('updatedAt') || baseSettings.updatedAt,
      };

      const [
        staffRows,
        itemRows,
        batchRows,
        customerRows,
        supplierRows,
        saleRows,
        purchaseRows,
        expenseRows,
        settlementRows,
        returnRows,
        auditRows,
      ] = await Promise.all([
        readTabRows('Staff'),
        readTabRows('Items'),
        readTabRows('Batches'),
        readTabRows('Customers'),
        readTabRows('Suppliers'),
        readTabRows('Sales'),
        readTabRows('Purchases'),
        readTabRows('Expenses'),
        readTabRows('Settlements'),
        readTabRows('Returns'),
        readTabRows('AuditLogs'),
      ]);

      this.data = {
        settings,
        staff: staffRows.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          role: (r.role === 'Admin' ? 'Admin' : 'Cashier') as UserRole,
          active: r.active !== 'false',
          passwordHash: r.passwordHash,
          createdAt: r.createdAt || new Date().toISOString(),
          lastLoginAt: r.lastLoginAt || undefined,
        })),
        items: itemRows.map((r) => ({
          id: r.id,
          sku: r.sku,
          category: r.category,
          name: r.name,
          brandName: r.brandName,
          manufacturer: r.manufacturer,
          unit: r.unit,
          purchasePrice: toNum(r.purchasePrice),
          sellingPrice: toNum(r.sellingPrice),
          minStockThreshold: toNum(r.minStockThreshold),
          preferredSupplierId: r.preferredSupplierId,
          hasShelfLife: r.hasShelfLife === 'true',
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        batches: batchRows.map((r) => ({
          id: r.id,
          itemId: r.itemId,
          itemName: r.itemName,
          brandName: r.brandName,
          batchNumber: r.batchNumber,
          supplierId: r.supplierId,
          supplierName: r.supplierName,
          purchaseDate: r.purchaseDate,
          manufacturingDate: r.manufacturingDate,
          expiryDate: r.expiryDate,
          initialQuantity: toNum(r.initialQuantity),
          remainingQuantity: toNum(r.remainingQuantity),
          unitCost: toNum(r.unitCost),
        })),
        customers: customerRows.map((r) => ({
          id: r.id,
          name: r.name,
          phone: r.phone,
          email: r.email,
          address: r.address,
          dateOfBirth: r.dateOfBirth,
          gender: (r.gender as CustomerRecord['gender']) || 'Not Specified',
          customerType: (r.customerType as CustomerRecord['customerType']) || 'Regular',
          notes: r.notes,
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        suppliers: supplierRows.map((r) => ({
          id: r.id,
          companyName: r.companyName,
          contactPerson: r.contactPerson,
          phone: r.phone,
          email: r.email,
          address: r.address,
          taxNumber: r.taxNumber,
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        sales: saleRows.map((r) => ({
          id: r.id,
          invoiceNumber: r.invoiceNumber,
          saleDate: r.saleDate,
          customerId: r.customerId,
          customerName: r.customerName,
          items: safeJsonParse(r.itemsJson, []),
          subtotal: toNum(r.subtotal),
          discount: toNum(r.discount),
          taxRate: toNum(r.taxRate),
          taxAmount: toNum(r.taxAmount),
          grandTotal: toNum(r.grandTotal),
          amountPaid: toNum(r.amountPaid),
          remainingBalance: toNum(r.remainingBalance),
          paymentStatus: (r.paymentStatus as SaleRecord['paymentStatus']) || 'Paid',
          paymentMethod: (r.paymentMethod as SaleRecord['paymentMethod']) || 'Cash',
          notes: r.notes,
          createdBy: r.createdBy,
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        purchases: purchaseRows.map((r) => ({
          id: r.id,
          poNumber: r.poNumber,
          supplierInvoiceNo: r.supplierInvoiceNo,
          supplierId: r.supplierId,
          supplierName: r.supplierName,
          orderDate: r.orderDate,
          receivedDate: r.receivedDate,
          status: (r.status as PurchaseRecord['status']) || 'Ordered',
          items: safeJsonParse(r.itemsJson, []),
          subtotal: toNum(r.subtotal),
          taxAmount: toNum(r.taxAmount),
          grandTotal: toNum(r.grandTotal),
          amountPaid: toNum(r.amountPaid),
          remainingBalance: toNum(r.remainingBalance),
          paymentMethod: (r.paymentMethod as PurchaseRecord['paymentMethod']) || 'Bank Transfer',
          notes: r.notes,
          createdBy: r.createdBy,
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        expenses: expenseRows.map((r) => ({
          id: r.id,
          date: r.date,
          category: (r.category as any) || 'Other',
          amount: toNum(r.amount),
          paymentMethod: (r.paymentMethod as any) || 'Cash',
          paidTo: r.paidTo,
          notes: r.notes,
          createdBy: r.createdBy,
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        settlements: settlementRows.map((r) => ({
          id: r.id,
          date: r.date,
          type: r.type === 'Supplier Payment' ? 'Supplier Payment' : 'Customer Receipt',
          partyId: r.partyId,
          partyName: r.partyName,
          referenceId: r.referenceId,
          amount: toNum(r.amount),
          paymentMethod: (r.paymentMethod as any) || 'Cash',
          notes: r.notes,
          createdBy: r.createdBy,
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        returns: returnRows.map((r) => ({
          id: r.id,
          returnNumber: r.returnNumber,
          date: r.date,
          type: r.type === 'Purchase Return' ? 'Purchase Return' : 'Sale Return',
          referenceId: r.referenceId,
          referenceNumber: r.referenceNumber,
          partyId: r.partyId,
          partyName: r.partyName,
          items: safeJsonParse(r.itemsJson, []),
          totalAmount: toNum(r.totalAmount),
          refundMethod: (r.refundMethod as any) || 'Cash',
          reason: r.reason,
          createdBy: r.createdBy,
          createdAt: r.createdAt || new Date().toISOString(),
        })),
        auditLogs: auditRows.map((r) => ({
          id: r.id,
          timestamp: r.timestamp,
          userId: r.userId,
          userName: r.userName,
          userRole: (r.userRole === 'Admin' ? 'Admin' : 'Cashier') as UserRole,
          action: r.action,
          entity: r.entity,
          details: r.details,
        })),
      };

      this.sheetsLoaded = true;
      this.sheetsActive = true;
      setSheetsLastError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync from Google Sheets.';
      // If the spreadsheet is brand-new and missing the ERP tabs, automatically initialize them once
      if (allowAutoInit && /unable to parse range/i.test(msg)) {
        try {
          console.log('Google Sheet tabs missing — auto-initializing workbook tabs...');
          await this.initializeWorkbook(true);
          setSheetsLastError(null);
          return;
        } catch (initErr) {
          const initMsg =
            initErr instanceof Error ? initErr.message : 'Failed to initialize Google Sheet tabs.';
          this.sheetsActive = false;
          setSheetsLastError(initMsg);
          console.error('Failed to auto-initialize Google Sheets tabs:', initMsg);
          throw initErr;
        }
      }
      // Keep fallback data accessible while surfacing error status in settings
      this.sheetsActive = false;
      setSheetsLastError(msg);
      console.error('Failed to sync from Google Sheets:', msg);
      throw err;
    }
  }

  async initializeWorkbook(seedCurrentData = true): Promise<{ created: string[]; existing: string[] }> {
    const result = await ensureWorkbookTabs();
    this.sheetsActive = true;
    if (seedCurrentData) {
      const existingItems = await readTabRows('Items');
      if (existingItems.length === 0) {
        await Promise.all([
          this.persistTab('Settings'),
          this.persistTab('Staff'),
          this.persistTab('Items'),
          this.persistTab('Batches'),
          this.persistTab('Customers'),
          this.persistTab('Suppliers'),
          this.persistTab('Sales'),
          this.persistTab('Purchases'),
          this.persistTab('Expenses'),
          this.persistTab('Settlements'),
          this.persistTab('Returns'),
          this.persistTab('AuditLogs'),
        ]);
      } else {
        await this.syncFromSheets(false);
      }
    }
    this.sheetsLoaded = true;
    setSheetsLastError(null);
    return result;
  }

  private async persistTab(tab: SheetTabName): Promise<void> {
    if (!this.isSheetsMode() || !this.sheetsActive) return;
    switch (tab) {
      case 'Settings':
        await replaceTabRows(
          'Settings',
          Object.entries(this.data.settings).map(([key, value]) => ({
            key,
            value: String(value ?? ''),
          }))
        );
        break;
      case 'Staff':
        await replaceTabRows('Staff', this.data.staff as unknown as Record<string, unknown>[]);
        break;
      case 'Items':
        await replaceTabRows('Items', this.data.items as unknown as Record<string, unknown>[]);
        break;
      case 'Batches':
        await replaceTabRows('Batches', this.data.batches as unknown as Record<string, unknown>[]);
        break;
      case 'Customers':
        await replaceTabRows('Customers', this.data.customers as unknown as Record<string, unknown>[]);
        break;
      case 'Suppliers':
        await replaceTabRows('Suppliers', this.data.suppliers as unknown as Record<string, unknown>[]);
        break;
      case 'Sales':
        await replaceTabRows(
          'Sales',
          this.data.sales.map((s) => ({
            ...s,
            itemsJson: JSON.stringify(s.items),
          }))
        );
        break;
      case 'Purchases':
        await replaceTabRows(
          'Purchases',
          this.data.purchases.map((p) => ({
            ...p,
            itemsJson: JSON.stringify(p.items),
          }))
        );
        break;
      case 'Expenses':
        await replaceTabRows('Expenses', this.data.expenses as unknown as Record<string, unknown>[]);
        break;
      case 'Settlements':
        await replaceTabRows('Settlements', this.data.settlements as unknown as Record<string, unknown>[]);
        break;
      case 'Returns':
        await replaceTabRows(
          'Returns',
          this.data.returns.map((r) => ({
            ...r,
            itemsJson: JSON.stringify(r.items),
          }))
        );
        break;
      case 'AuditLogs':
        await replaceTabRows('AuditLogs', this.data.auditLogs as unknown as Record<string, unknown>[]);
        break;
    }
  }

  private async logAudit(
    actor: { id: string; name: string; role: UserRole },
    action: string,
    entity: string,
    details: string
  ): Promise<void> {
    const entry: AuditLogRecord = {
      id: makeId('AUD'),
      timestamp: new Date().toISOString(),
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action,
      entity,
      details,
    };
    this.data.auditLogs.unshift(entry);
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 500);
    }
    await this.persistTab('AuditLogs');
  }

  // ---- Staff & Auth ----
  hasAdminAccount(): boolean {
    return this.data.staff.some((s) => s.role === 'Admin' && s.active);
  }

  getStoredStaff(): StoredStaffUser[] {
    return this.data.staff;
  }

  getPublicStaff(): StaffUser[] {
    return this.data.staff.map(({ passwordHash: _ph, ...rest }) => rest);
  }

  findStaffByEmail(email: string): StoredStaffUser | undefined {
    const normalized = email.trim().toLowerCase();
    return this.data.staff.find((s) => s.email.toLowerCase() === normalized);
  }

  async createStaff(input: {
    name: string;
    email: string;
    role: UserRole;
    passwordHash: string;
    actor?: { id: string; name: string; role: UserRole };
  }): Promise<StaffUser> {
    if (this.findStaffByEmail(input.email)) {
      throw new Error('A staff account with that email already exists.');
    }
    const user: StoredStaffUser = {
      id: makeId('USR'),
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      role: input.role,
      active: true,
      passwordHash: input.passwordHash,
      createdAt: new Date().toISOString(),
    };
    this.data.staff.push(user);
    await this.persistTab('Staff');
    if (input.actor) {
      await this.logAudit(
        input.actor,
        'STAFF_CREATED',
        user.id,
        `Created ${user.role} account for ${user.name} (${user.email}).`
      );
    }
    const { passwordHash: _ph, ...pub } = user;
    return pub;
  }

  async updateStaff(
    id: string,
    patch: Partial<Pick<StoredStaffUser, 'name' | 'role' | 'active' | 'passwordHash'>>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<StaffUser> {
    const target = this.data.staff.find((s) => s.id === id);
    if (!target) throw new Error('Staff user not found.');
    if (patch.name !== undefined) target.name = patch.name.trim();
    if (patch.role !== undefined) target.role = patch.role;
    if (patch.active !== undefined) target.active = patch.active;
    if (patch.passwordHash !== undefined) target.passwordHash = patch.passwordHash;
    await this.persistTab('Staff');
    await this.logAudit(
      actor,
      'STAFF_UPDATED',
      target.id,
      `Updated staff user ${target.name} (${target.role}, ${target.active ? 'Active' : 'Disabled'}).`
    );
    const { passwordHash: _ph, ...pub } = target;
    return pub;
  }

  async recordLogin(userId: string): Promise<void> {
    const user = this.data.staff.find((s) => s.id === userId);
    if (user) {
      user.lastLoginAt = new Date().toISOString();
      await this.persistTab('Staff');
    }
  }

  // ---- Hydrated Entities ----
  getBatches(): BatchRecord[] {
    return this.data.batches
      .map((b) => {
        const item = this.data.items.find((i) => i.id === b.itemId);
        const days = daysUntil(b.expiryDate);
        let status: BatchStatus = 'Active';
        if (b.remainingQuantity <= 0) {
          status = 'Depleted';
        } else if (days !== null && days < 0) {
          status = 'Expired';
        } else if (days !== null && days <= 30) {
          status = 'Expiring Soon';
        } else if (item && b.remainingQuantity <= Math.max(5, Math.ceil(item.minStockThreshold * 0.4))) {
          status = 'Low Stock';
        }
        return { ...b, status };
      })
      .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31'));
  }

  getItems(): ItemRecord[] {
    const batches = this.getBatches();
    return this.data.items.map((item) => {
      const totalStock = batches
        .filter((b) => b.itemId === item.id && b.status !== 'Expired')
        .reduce((acc, b) => acc + Math.max(0, b.remainingQuantity), 0);
      const supplier = this.data.suppliers.find((s) => s.id === item.preferredSupplierId);
      let stockStatus: ItemRecord['stockStatus'] = 'In Stock';
      if (totalStock <= 0) stockStatus = 'Out of Stock';
      else if (totalStock <= item.minStockThreshold) stockStatus = 'Low Stock';
      return {
        ...item,
        preferredSupplierName: supplier?.companyName || 'Unassigned',
        totalStock,
        stockStatus,
      };
    });
  }

  getCustomers(): CustomerRecord[] {
    const saleRefs = new Set<string>();
    this.data.sales.forEach((s) => {
      saleRefs.add(s.id);
      saleRefs.add(s.invoiceNumber);
    });

    return this.data.customers.map((c) => {
      const cSales = this.data.sales.filter((s) => s.customerId === c.id);
      const totalPurchases = cSales.reduce((acc, s) => acc + s.grandTotal, 0);
      const paidOnSales = cSales.reduce((acc, s) => acc + s.amountPaid, 0);
      const standaloneReceipts = this.data.settlements
        .filter(
          (st) =>
            st.type === 'Customer Receipt' &&
            st.partyId === c.id &&
            !saleRefs.has(st.referenceId)
        )
        .reduce((acc, st) => acc + st.amount, 0);
      const accountCreditReturns = this.data.returns
        .filter(
          (r) =>
            r.type === 'Sale Return' &&
            r.partyId === c.id &&
            r.refundMethod === 'Account Credit'
        )
        .reduce((acc, r) => acc + r.totalAmount, 0);

      const totalPaid = paidOnSales + standaloneReceipts;
      const outstandingBalance = Math.max(0, totalPurchases - totalPaid - accountCreditReturns);
      return { ...c, totalPurchases, totalPaid, outstandingBalance };
    });
  }

  getSuppliers(): SupplierRecord[] {
    const poRefs = new Set<string>();
    this.data.purchases.forEach((p) => {
      poRefs.add(p.id);
      poRefs.add(p.poNumber);
    });

    return this.data.suppliers.map((s) => {
      const sPurchases = this.data.purchases.filter(
        (p) => p.supplierId === s.id && p.status !== 'Cancelled'
      );
      const totalPurchases = sPurchases.reduce((acc, p) => acc + p.grandTotal, 0);
      const paidOnPurchases = sPurchases.reduce((acc, p) => acc + p.amountPaid, 0);
      const standalonePayments = this.data.settlements
        .filter(
          (st) =>
            st.type === 'Supplier Payment' &&
            st.partyId === s.id &&
            !poRefs.has(st.referenceId)
        )
        .reduce((acc, st) => acc + st.amount, 0);
      const supplierCredits = this.data.returns
        .filter((r) => r.type === 'Purchase Return' && r.partyId === s.id)
        .reduce((acc, r) => acc + r.totalAmount, 0);

      const totalPaid = paidOnPurchases + standalonePayments;
      const outstandingBalance = Math.max(0, totalPurchases - totalPaid - supplierCredits);
      return { ...s, totalPurchases, totalPaid, outstandingBalance };
    });
  }

  getBootstrap(role: UserRole): BootstrapPayload {
    return {
      settings: this.data.settings,
      sheetsStatus: getSheetsStatus(),
      items: this.getItems(),
      batches: this.getBatches(),
      customers: this.getCustomers(),
      suppliers: this.getSuppliers(),
      sales: [...this.data.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      purchases: [...this.data.purchases].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      expenses: [...this.data.expenses].sort((a, b) => b.date.localeCompare(a.date)),
      settlements: [...this.data.settlements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      returns: [...this.data.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      staff: role === 'Admin' ? this.getPublicStaff() : [],
      auditLogs: role === 'Admin' ? this.data.auditLogs : [],
    };
  }

  getDashboardSummary(): DashboardSummary {
    const today = new Date().toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);

    const items = this.getItems();
    const batches = this.getBatches();
    const customers = this.getCustomers();
    const suppliers = this.getSuppliers();

    const saleProfit = (sale: SaleRecord) => {
      const cogs = sale.items.reduce((acc, line) => acc + line.quantity * line.unitCost, 0);
      return sale.grandTotal - sale.taxAmount - cogs;
    };

    const todaySalesList = this.data.sales.filter((s) => s.saleDate === today);
    const monthlySalesList = this.data.sales.filter((s) => s.saleDate.startsWith(monthPrefix));
    const monthlyExpenses = this.data.expenses
      .filter((e) => e.date.startsWith(monthPrefix))
      .reduce((acc, e) => acc + e.amount, 0);

    const todaySales = todaySalesList.reduce((acc, s) => acc + s.grandTotal, 0);
    const todayProfit = todaySalesList.reduce((acc, s) => acc + saleProfit(s), 0);
    const monthlySales = monthlySalesList.reduce((acc, s) => acc + s.grandTotal, 0);
    const monthlyProfit = monthlySalesList.reduce((acc, s) => acc + saleProfit(s), 0) - monthlyExpenses;

    const inventoryValue = batches.reduce(
      (acc, b) => acc + Math.max(0, b.remainingQuantity) * b.unitCost,
      0
    );
    const inventoryRetailValue = batches.reduce((acc, b) => {
      const item = items.find((i) => i.id === b.itemId);
      return acc + Math.max(0, b.remainingQuantity) * (item?.sellingPrice || b.unitCost);
    }, 0);

    const customerReceivables = customers.reduce((acc, c) => acc + c.outstandingBalance, 0);
    const supplierPayables = suppliers.reduce((acc, s) => acc + s.outstandingBalance, 0);

    const lowStockItems = items.filter((i) => i.stockStatus === 'Low Stock');
    const outOfStockItems = items.filter((i) => i.stockStatus === 'Out of Stock');
    const expiringBatches = batches.filter(
      (b) => b.status === 'Expiring Soon' || b.status === 'Expired'
    );

    const itemPerfMap = new Map<
      string,
      { itemId: string; name: string; brandName: string; category: string; qtySold: number; revenue: number; profit: number }
    >();
    const catPerfMap = new Map<string, { category: string; sales: number; profit: number }>();

    this.data.sales.forEach((sale) => {
      sale.items.forEach((line) => {
        const meta = items.find((i) => i.id === line.itemId);
        const category = meta?.category || 'General';
        const lineProfit = line.lineTotal - line.quantity * line.unitCost;
        const curr = itemPerfMap.get(line.itemId) || {
          itemId: line.itemId,
          name: line.itemName,
          brandName: line.brandName,
          category,
          qtySold: 0,
          revenue: 0,
          profit: 0,
        };
        curr.qtySold += line.quantity;
        curr.revenue += line.lineTotal;
        curr.profit += lineProfit;
        itemPerfMap.set(line.itemId, curr);

        const cCurr = catPerfMap.get(category) || { category, sales: 0, profit: 0 };
        cCurr.sales += line.lineTotal;
        cCurr.profit += lineProfit;
        catPerfMap.set(category, cCurr);
      });
    });

    const dailyChart: DashboardSummary['dailyChart'] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
      const daySales = this.data.sales.filter((s) => s.saleDate === dateStr);
      const dayExp = this.data.expenses
        .filter((e) => e.date === dateStr)
        .reduce((acc, e) => acc + e.amount, 0);
      dailyChart.push({
        date: dateStr,
        label,
        sales: daySales.reduce((acc, s) => acc + s.grandTotal, 0),
        profit: daySales.reduce((acc, s) => acc + saleProfit(s), 0),
        expenses: dayExp,
      });
    }

    return {
      todaySales,
      todayProfit,
      monthlySales,
      monthlyProfit,
      monthlyExpenses,
      inventoryValue,
      inventoryRetailValue,
      totalCustomers: customers.filter((c) => c.id !== 'CUS-WALK').length,
      totalSuppliers: suppliers.length,
      customerReceivables,
      supplierPayables,
      lowStockItems,
      outOfStockItems,
      expiringBatches,
      topSellingItems: [...itemPerfMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6),
      recentPurchases: [...this.data.purchases].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
      recentItems: [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
      recentSales: [...this.data.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
      dailyChart,
      categoryChart: [...catPerfMap.values()].sort((a, b) => b.sales - a.sales),
    };
  }

  // ---- Mutations: Items ----
  async createItem(
    input: Omit<ItemRecord, 'id' | 'createdAt' | 'preferredSupplierName' | 'totalStock' | 'stockStatus'>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<ItemRecord> {
    const item: ItemRecord = {
      ...input,
      id: makeId('ITM'),
      createdAt: new Date().toISOString(),
    };
    this.data.items.push(item);
    await this.persistTab('Items');
    await this.logAudit(
      actor,
      'ITEM_CREATED',
      item.id,
      `Added item ${item.brandName} — ${item.name} (Cost: ${item.purchasePrice}, Sale: ${item.sellingPrice}).`
    );
    return this.getItems().find((i) => i.id === item.id)!;
  }

  async updateItem(
    id: string,
    patch: Partial<Omit<ItemRecord, 'id' | 'createdAt'>>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<ItemRecord> {
    const idx = this.data.items.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Item not found.');
    this.data.items[idx] = { ...this.data.items[idx], ...patch, id };
    await this.persistTab('Items');
    await this.logAudit(
      actor,
      'ITEM_UPDATED',
      id,
      `Updated item ${this.data.items[idx].brandName} — ${this.data.items[idx].name}.`
    );
    return this.getItems().find((i) => i.id === id)!;
  }

  async deleteItem(id: string, actor: { id: string; name: string; role: UserRole }): Promise<void> {
    const item = this.data.items.find((i) => i.id === id);
    if (!item) throw new Error('Item not found.');
    const hasStock = this.data.batches.some((b) => b.itemId === id && b.remainingQuantity > 0);
    if (hasStock) {
      throw new Error('Cannot delete an item that still has remaining batch stock.');
    }
    this.data.items = this.data.items.filter((i) => i.id !== id);
    await this.persistTab('Items');
    await this.logAudit(actor, 'ITEM_DELETED', id, `Deleted item ${item.brandName} — ${item.name}.`);
  }

  // ---- Mutations: Batches ----
  async createBatch(
    input: {
      itemId: string;
      batchNumber: string;
      supplierId: string;
      purchaseDate: string;
      manufacturingDate: string;
      expiryDate: string;
      initialQuantity: number;
      unitCost: number;
    },
    actor: { id: string; name: string; role: UserRole }
  ): Promise<BatchRecord> {
    const item = this.data.items.find((i) => i.id === input.itemId);
    if (!item) throw new Error('Referenced item not found.');
    const supplier = this.data.suppliers.find((s) => s.id === input.supplierId);
    const batch = {
      id: makeId('BAT'),
      itemId: item.id,
      itemName: item.name,
      brandName: item.brandName,
      batchNumber: input.batchNumber.trim(),
      supplierId: supplier?.id || input.supplierId,
      supplierName: supplier?.companyName || 'Direct Supply',
      purchaseDate: input.purchaseDate,
      manufacturingDate: input.manufacturingDate,
      expiryDate: input.expiryDate,
      initialQuantity: input.initialQuantity,
      remainingQuantity: input.initialQuantity,
      unitCost: input.unitCost,
    };
    this.data.batches.push(batch);
    await this.persistTab('Batches');
    await this.logAudit(
      actor,
      'BATCH_CREATED',
      batch.id,
      `Created batch ${batch.batchNumber} for ${item.brandName} ${item.name} (${batch.initialQuantity} units).`
    );
    return this.getBatches().find((b) => b.id === batch.id)!;
  }

  async adjustBatchStock(
    id: string,
    delta: number,
    reason: string,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<BatchRecord> {
    const batch = this.data.batches.find((b) => b.id === id);
    if (!batch) throw new Error('Batch not found.');
    const nextQty = batch.remainingQuantity + delta;
    if (nextQty < 0) throw new Error('Adjustment would make batch quantity negative.');
    const prevQty = batch.remainingQuantity;
    batch.remainingQuantity = nextQty;
    await this.persistTab('Batches');
    await this.logAudit(
      actor,
      'STOCK_ADJUSTED',
      batch.id,
      `Batch ${batch.batchNumber} (${batch.brandName} ${batch.itemName}): ${prevQty} → ${nextQty} (${delta >= 0 ? '+' : ''}${delta}). Reason: ${reason}`
    );
    return this.getBatches().find((b) => b.id === id)!;
  }

  // ---- Mutations: Customers ----
  async createCustomer(
    input: Omit<CustomerRecord, 'id' | 'createdAt' | 'totalPurchases' | 'totalPaid' | 'outstandingBalance'>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<CustomerRecord> {
    const customer = {
      ...input,
      id: makeId('CUS'),
      createdAt: new Date().toISOString(),
    };
    this.data.customers.push(customer);
    await this.persistTab('Customers');
    await this.logAudit(actor, 'CUSTOMER_CREATED', customer.id, `Added customer ${customer.name} (${customer.customerType}).`);
    return this.getCustomers().find((c) => c.id === customer.id)!;
  }

  async updateCustomer(
    id: string,
    patch: Partial<Omit<CustomerRecord, 'id' | 'createdAt' | 'totalPurchases' | 'totalPaid' | 'outstandingBalance'>>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<CustomerRecord> {
    const idx = this.data.customers.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Customer not found.');
    this.data.customers[idx] = { ...this.data.customers[idx], ...patch, id };
    await this.persistTab('Customers');
    await this.logAudit(actor, 'CUSTOMER_UPDATED', id, `Updated customer profile ${this.data.customers[idx].name}.`);
    return this.getCustomers().find((c) => c.id === id)!;
  }

  async deleteCustomer(id: string, actor: { id: string; name: string; role: UserRole }): Promise<void> {
    if (id === 'CUS-WALK') throw new Error('Default Walk-In customer cannot be deleted.');
    const cust = this.data.customers.find((c) => c.id === id);
    if (!cust) throw new Error('Customer not found.');
    this.data.customers = this.data.customers.filter((c) => c.id !== id);
    await this.persistTab('Customers');
    await this.logAudit(actor, 'CUSTOMER_DELETED', id, `Deleted customer ${cust.name}.`);
  }

  // ---- Mutations: Suppliers ----
  async createSupplier(
    input: Omit<SupplierRecord, 'id' | 'createdAt' | 'totalPurchases' | 'totalPaid' | 'outstandingBalance'>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<SupplierRecord> {
    const supplier = {
      ...input,
      id: makeId('SUP'),
      createdAt: new Date().toISOString(),
    };
    this.data.suppliers.push(supplier);
    await this.persistTab('Suppliers');
    await this.logAudit(actor, 'SUPPLIER_CREATED', supplier.id, `Added supplier ${supplier.companyName}.`);
    return this.getSuppliers().find((s) => s.id === supplier.id)!;
  }

  async updateSupplier(
    id: string,
    patch: Partial<Omit<SupplierRecord, 'id' | 'createdAt' | 'totalPurchases' | 'totalPaid' | 'outstandingBalance'>>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<SupplierRecord> {
    const idx = this.data.suppliers.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Supplier not found.');
    this.data.suppliers[idx] = { ...this.data.suppliers[idx], ...patch, id };
    await this.persistTab('Suppliers');
    await this.logAudit(actor, 'SUPPLIER_UPDATED', id, `Updated supplier ${this.data.suppliers[idx].companyName}.`);
    return this.getSuppliers().find((s) => s.id === id)!;
  }

  async deleteSupplier(id: string, actor: { id: string; name: string; role: UserRole }): Promise<void> {
    const sup = this.data.suppliers.find((s) => s.id === id);
    if (!sup) throw new Error('Supplier not found.');
    this.data.suppliers = this.data.suppliers.filter((s) => s.id !== id);
    await this.persistTab('Suppliers');
    await this.logAudit(actor, 'SUPPLIER_DELETED', id, `Deleted supplier ${sup.companyName}.`);
  }

  // ---- Mutations: Sales (POS) ----
  async createSale(
    input: {
      customerId: string;
      saleDate: string;
      items: Array<{ itemId: string; batchId?: string; quantity: number; unitPrice: number }>;
      discount: number;
      taxRate: number;
      amountPaid: number;
      paymentMethod: SaleRecord['paymentMethod'];
      notes: string;
    },
    actor: { id: string; name: string; role: UserRole }
  ): Promise<SaleRecord> {
    const customer = this.data.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new Error('Selected customer not found.');
    if (input.items.length === 0) throw new Error('Sale must include at least one line item.');

    const lineItems: SaleRecord['items'] = [];
    // Track deductions locally so we only commit once all lines validate
    const deductions: Array<{ batchId: string; qty: number }> = [];
    const workingRemaining = new Map<string, number>();
    this.data.batches.forEach((b) => workingRemaining.set(b.id, b.remainingQuantity));

    for (const line of input.items) {
      const item = this.data.items.find((i) => i.id === line.itemId);
      if (!item) throw new Error(`Item ${line.itemId} not found.`);
      if (line.quantity <= 0) throw new Error(`Invalid quantity for ${item.name}.`);

      if (line.batchId) {
        const batch = this.data.batches.find((b) => b.id === line.batchId && b.itemId === item.id);
        if (!batch) throw new Error(`Selected batch not found for ${item.name}.`);
        const available = workingRemaining.get(batch.id) || 0;
        if (available < line.quantity) {
          throw new Error(`Insufficient stock in batch ${batch.batchNumber} (${available} available).`);
        }
        workingRemaining.set(batch.id, available - line.quantity);
        deductions.push({ batchId: batch.id, qty: line.quantity });
        lineItems.push({
          itemId: item.id,
          itemName: item.name,
          brandName: item.brandName,
          unit: item.unit,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          unitCost: batch.unitCost,
          lineTotal: line.quantity * line.unitPrice,
        });
      } else {
        // Automatic FEFO batch allocation (non-expired, earliest expiry first)
        const candidateBatches = this.data.batches
          .filter((b) => {
            if (b.itemId !== item.id) return false;
            const days = daysUntil(b.expiryDate);
            if (days !== null && days < 0) return false;
            return (workingRemaining.get(b.id) || 0) > 0;
          })
          .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31'));

        let remainingToFill = line.quantity;
        for (const batch of candidateBatches) {
          if (remainingToFill <= 0) break;
          const avail = workingRemaining.get(batch.id) || 0;
          const take = Math.min(avail, remainingToFill);
          workingRemaining.set(batch.id, avail - take);
          deductions.push({ batchId: batch.id, qty: take });
          lineItems.push({
            itemId: item.id,
            itemName: item.name,
            brandName: item.brandName,
            unit: item.unit,
            batchId: batch.id,
            batchNumber: batch.batchNumber,
            quantity: take,
            unitPrice: line.unitPrice,
            unitCost: batch.unitCost,
            lineTotal: take * line.unitPrice,
          });
          remainingToFill -= take;
        }
        if (remainingToFill > 0) {
          throw new Error(`Insufficient non-expired stock for ${item.brandName} — ${item.name}.`);
        }
      }
    }

    const subtotal = lineItems.reduce((acc, l) => acc + l.lineTotal, 0);
    const discount = Math.min(subtotal, Math.max(0, input.discount));
    const taxable = Math.max(0, subtotal - discount);
    const taxRate = Math.max(0, input.taxRate);
    const taxAmount = Math.round(taxable * (taxRate / 100) * 100) / 100;
    const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;
    const amountPaid = Math.min(grandTotal, Math.max(0, input.amountPaid));
    const remainingBalance = Math.max(0, Math.round((grandTotal - amountPaid) * 100) / 100);
    const paymentStatus: SaleRecord['paymentStatus'] =
      remainingBalance === 0 ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Unpaid';

    // Commit stock deductions
    for (const d of deductions) {
      const batch = this.data.batches.find((b) => b.id === d.batchId);
      if (batch) batch.remainingQuantity -= d.qty;
    }

    const seq = 1041 + this.data.sales.length + 1;
    const invoiceNumber = `INV-${new Date().getFullYear()}-${seq}`;
    const sale: SaleRecord = {
      id: makeId('SAL'),
      invoiceNumber,
      saleDate: input.saleDate,
      customerId: customer.id,
      customerName: customer.name,
      items: lineItems,
      subtotal,
      discount,
      taxRate,
      taxAmount,
      grandTotal,
      amountPaid,
      remainingBalance,
      paymentStatus,
      paymentMethod: input.paymentMethod,
      notes: input.notes,
      createdBy: actor.name,
      createdAt: new Date().toISOString(),
    };
    this.data.sales.unshift(sale);

    if (amountPaid > 0) {
      this.data.settlements.unshift({
        id: makeId('SET'),
        date: sale.saleDate,
        type: 'Customer Receipt',
        partyId: customer.id,
        partyName: customer.name,
        referenceId: sale.invoiceNumber,
        amount: amountPaid,
        paymentMethod: sale.paymentMethod,
        notes: `Payment on invoice ${sale.invoiceNumber}`,
        createdBy: actor.name,
        createdAt: sale.createdAt,
      });
      await this.persistTab('Settlements');
    }

    await Promise.all([this.persistTab('Batches'), this.persistTab('Sales')]);
    await this.logAudit(
      actor,
      'SALE_CREATED',
      sale.invoiceNumber,
      `Sale to ${customer.name} totaling ${this.data.settings.currencySymbol} ${grandTotal.toFixed(2)} (${paymentStatus} · ${sale.paymentMethod}).`
    );
    return sale;
  }

  // ---- Mutations: Purchases ----
  async createPurchase(
    input: {
      supplierId: string;
      supplierInvoiceNo: string;
      orderDate: string;
      status: 'Ordered' | 'Received';
      items: Array<{
        itemId: string;
        batchNumber: string;
        manufacturingDate: string;
        expiryDate: string;
        quantity: number;
        unitCost: number;
      }>;
      taxAmount: number;
      amountPaid: number;
      paymentMethod: PurchaseRecord['paymentMethod'];
      notes: string;
    },
    actor: { id: string; name: string; role: UserRole }
  ): Promise<PurchaseRecord> {
    const supplier = this.data.suppliers.find((s) => s.id === input.supplierId);
    if (!supplier) throw new Error('Selected supplier not found.');
    if (input.items.length === 0) throw new Error('Purchase must include at least one item.');

    const lineItems = input.items.map((line) => {
      const item = this.data.items.find((i) => i.id === line.itemId);
      if (!item) throw new Error(`Item ${line.itemId} not found.`);
      return {
        itemId: item.id,
        itemName: item.name,
        brandName: item.brandName,
        unit: item.unit,
        batchNumber: line.batchNumber.trim() || `B-${Date.now().toString().slice(-5)}`,
        manufacturingDate: line.manufacturingDate,
        expiryDate: line.expiryDate,
        quantity: line.quantity,
        unitCost: line.unitCost,
        lineTotal: line.quantity * line.unitCost,
      };
    });

    const subtotal = lineItems.reduce((acc, l) => acc + l.lineTotal, 0);
    const taxAmount = Math.max(0, input.taxAmount);
    const grandTotal = subtotal + taxAmount;
    const amountPaid = Math.min(grandTotal, Math.max(0, input.amountPaid));
    const remainingBalance = Math.max(0, grandTotal - amountPaid);

    const poNumber = `PO-${new Date().getFullYear()}-${String(91 + this.data.purchases.length + 1).padStart(4, '0')}`;
    const purchase: PurchaseRecord = {
      id: makeId('PUR'),
      poNumber,
      supplierInvoiceNo: input.supplierInvoiceNo.trim(),
      supplierId: supplier.id,
      supplierName: supplier.companyName,
      orderDate: input.orderDate,
      receivedDate: input.status === 'Received' ? input.orderDate : '',
      status: input.status,
      items: lineItems,
      subtotal,
      taxAmount,
      grandTotal,
      amountPaid,
      remainingBalance,
      paymentMethod: input.paymentMethod,
      notes: input.notes,
      createdBy: actor.name,
      createdAt: new Date().toISOString(),
    };

    this.data.purchases.unshift(purchase);

    if (purchase.status === 'Received') {
      for (const line of lineItems) {
        this.data.batches.push({
          id: makeId('BAT'),
          itemId: line.itemId,
          itemName: line.itemName,
          brandName: line.brandName,
          batchNumber: line.batchNumber,
          supplierId: supplier.id,
          supplierName: supplier.companyName,
          purchaseDate: purchase.receivedDate,
          manufacturingDate: line.manufacturingDate,
          expiryDate: line.expiryDate,
          initialQuantity: line.quantity,
          remainingQuantity: line.quantity,
          unitCost: line.unitCost,
        });
      }
      await this.persistTab('Batches');
    }

    if (amountPaid > 0) {
      this.data.settlements.unshift({
        id: makeId('SET'),
        date: purchase.orderDate,
        type: 'Supplier Payment',
        partyId: supplier.id,
        partyName: supplier.companyName,
        referenceId: purchase.poNumber,
        amount: amountPaid,
        paymentMethod: purchase.paymentMethod,
        notes: `Initial payment for ${purchase.poNumber}`,
        createdBy: actor.name,
        createdAt: purchase.createdAt,
      });
      await this.persistTab('Settlements');
    }

    await this.persistTab('Purchases');
    await this.logAudit(
      actor,
      purchase.status === 'Received' ? 'PURCHASE_RECEIVED' : 'PURCHASE_ORDERED',
      purchase.poNumber,
      `${purchase.status} PO from ${supplier.companyName} (${this.data.settings.currencySymbol} ${grandTotal.toFixed(2)}).`
    );
    return purchase;
  }

  async receivePurchase(
    id: string,
    supplierInvoiceNo: string,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<PurchaseRecord> {
    const purchase = this.data.purchases.find((p) => p.id === id);
    if (!purchase) throw new Error('Purchase order not found.');
    if (purchase.status === 'Received') throw new Error('Purchase order already received.');
    if (purchase.status === 'Cancelled') throw new Error('Cancelled purchase order cannot be received.');

    purchase.status = 'Received';
    purchase.receivedDate = new Date().toISOString().slice(0, 10);
    if (supplierInvoiceNo.trim()) {
      purchase.supplierInvoiceNo = supplierInvoiceNo.trim();
    }

    for (const line of purchase.items) {
      this.data.batches.push({
        id: makeId('BAT'),
        itemId: line.itemId,
        itemName: line.itemName,
        brandName: line.brandName,
        batchNumber: line.batchNumber,
        supplierId: purchase.supplierId,
        supplierName: purchase.supplierName,
        purchaseDate: purchase.receivedDate,
        manufacturingDate: line.manufacturingDate,
        expiryDate: line.expiryDate,
        initialQuantity: line.quantity,
        remainingQuantity: line.quantity,
        unitCost: line.unitCost,
      });
    }

    await Promise.all([this.persistTab('Purchases'), this.persistTab('Batches')]);
    await this.logAudit(
      actor,
      'PURCHASE_RECEIVED',
      purchase.poNumber,
      `Goods received for ${purchase.poNumber} (${purchase.items.length} line items added to batches).`
    );
    return purchase;
  }

  // ---- Mutations: Expenses ----
  async createExpense(
    input: {
      date: string;
      category: any;
      amount: number;
      paymentMethod: any;
      paidTo: string;
      notes: string;
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    const expense = {
      id: makeId('EXP'),
      ...input,
      createdBy: actor.name,
      createdAt: new Date().toISOString(),
    };
    this.data.expenses.unshift(expense);
    await this.persistTab('Expenses');
    await this.logAudit(
      actor,
      'EXPENSE_RECORDED',
      expense.id,
      `Recorded ${expense.category} expense of ${this.data.settings.currencySymbol} ${expense.amount.toFixed(2)} to ${expense.paidTo}.`
    );
    return expense;
  }

  async deleteExpense(id: string, actor: { id: string; name: string; role: UserRole }): Promise<void> {
    const target = this.data.expenses.find((e) => e.id === id);
    if (!target) throw new Error('Expense record not found.');
    this.data.expenses = this.data.expenses.filter((e) => e.id !== id);
    await this.persistTab('Expenses');
    await this.logAudit(actor, 'EXPENSE_DELETED', id, `Deleted expense ${target.category} (${target.amount}).`);
  }

  // ---- Mutations: Settlements ----
  async createSettlement(
    input: {
      date: string;
      type: 'Customer Receipt' | 'Supplier Payment';
      partyId: string;
      referenceId: string;
      amount: number;
      paymentMethod: any;
      notes: string;
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    let partyName = '';
    if (input.type === 'Customer Receipt') {
      const cust = this.data.customers.find((c) => c.id === input.partyId);
      if (!cust) throw new Error('Customer not found.');
      partyName = cust.name;

      if (input.referenceId) {
        const sale = this.data.sales.find(
          (s) => s.id === input.referenceId || s.invoiceNumber === input.referenceId
        );
        if (sale) {
          sale.amountPaid = Math.min(sale.grandTotal, sale.amountPaid + input.amount);
          sale.remainingBalance = Math.max(0, sale.grandTotal - sale.amountPaid);
          sale.paymentStatus =
            sale.remainingBalance === 0 ? 'Paid' : sale.amountPaid > 0 ? 'Partial' : 'Unpaid';
          await this.persistTab('Sales');
        }
      }
    } else {
      const sup = this.data.suppliers.find((s) => s.id === input.partyId);
      if (!sup) throw new Error('Supplier not found.');
      partyName = sup.companyName;

      if (input.referenceId) {
        const po = this.data.purchases.find(
          (p) => p.id === input.referenceId || p.poNumber === input.referenceId
        );
        if (po) {
          po.amountPaid = Math.min(po.grandTotal, po.amountPaid + input.amount);
          po.remainingBalance = Math.max(0, po.grandTotal - po.amountPaid);
          await this.persistTab('Purchases');
        }
      }
    }

    const settlement = {
      id: makeId('SET'),
      date: input.date,
      type: input.type,
      partyId: input.partyId,
      partyName,
      referenceId: input.referenceId.trim(),
      amount: input.amount,
      paymentMethod: input.paymentMethod,
      notes: input.notes,
      createdBy: actor.name,
      createdAt: new Date().toISOString(),
    };
    this.data.settlements.unshift(settlement);
    await this.persistTab('Settlements');
    await this.logAudit(
      actor,
      input.type === 'Customer Receipt' ? 'CUSTOMER_PAYMENT' : 'SUPPLIER_PAYMENT',
      settlement.id,
      `${input.type} · ${partyName}: ${this.data.settings.currencySymbol} ${input.amount.toFixed(2)} (${input.paymentMethod}).`
    );
    return settlement;
  }

  // ---- Mutations: Returns ----
  async createReturn(
    input: {
      date: string;
      type: 'Sale Return' | 'Purchase Return';
      referenceId: string;
      partyId: string;
      items: Array<{ itemId: string; batchId: string; quantity: number; unitPrice: number }>;
      refundMethod: any;
      reason: string;
    },
    actor: { id: string; name: string; role: UserRole }
  ): Promise<ReturnRecord> {
    let partyName = '';
    let referenceNumber = input.referenceId;

    if (input.type === 'Sale Return') {
      const cust = this.data.customers.find((c) => c.id === input.partyId);
      if (!cust) throw new Error('Customer not found.');
      partyName = cust.name;
      const sale = this.data.sales.find((s) => s.id === input.referenceId || s.invoiceNumber === input.referenceId);
      if (sale) referenceNumber = sale.invoiceNumber;
    } else {
      const sup = this.data.suppliers.find((s) => s.id === input.partyId);
      if (!sup) throw new Error('Supplier not found.');
      partyName = sup.companyName;
      const po = this.data.purchases.find((p) => p.id === input.referenceId || p.poNumber === input.referenceId);
      if (po) referenceNumber = po.poNumber;
    }

    const lines: ReturnRecord['items'] = [];
    for (const l of input.items) {
      const item = this.data.items.find((i) => i.id === l.itemId);
      const batch = this.data.batches.find((b) => b.id === l.batchId);
      if (!item || !batch) throw new Error('Invalid item or batch selected for return.');
      if (l.quantity <= 0) throw new Error('Return quantity must be greater than zero.');

      if (input.type === 'Purchase Return' && batch.remainingQuantity < l.quantity) {
        throw new Error(`Batch ${batch.batchNumber} only has ${batch.remainingQuantity} units left to return.`);
      }

      if (input.type === 'Sale Return') {
        batch.remainingQuantity += l.quantity;
      } else {
        batch.remainingQuantity -= l.quantity;
      }

      lines.push({
        itemId: item.id,
        itemName: item.name,
        brandName: item.brandName,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.quantity * l.unitPrice,
      });
    }

    const totalAmount = lines.reduce((acc, l) => acc + l.lineTotal, 0);
    const prefix = input.type === 'Sale Return' ? 'SRN' : 'PRN';
    const ret: ReturnRecord = {
      id: makeId('RET'),
      returnNumber: `${prefix}-${new Date().getFullYear()}-${String(this.data.returns.length + 1).padStart(3, '0')}`,
      date: input.date,
      type: input.type,
      referenceId: input.referenceId,
      referenceNumber,
      partyId: input.partyId,
      partyName,
      items: lines,
      totalAmount,
      refundMethod: input.refundMethod,
      reason: input.reason,
      createdBy: actor.name,
      createdAt: new Date().toISOString(),
    };

    this.data.returns.unshift(ret);
    await Promise.all([this.persistTab('Batches'), this.persistTab('Returns')]);
    await this.logAudit(
      actor,
      input.type === 'Sale Return' ? 'SALE_RETURN' : 'PURCHASE_RETURN',
      ret.returnNumber,
      `${input.type} for ${partyName} (${referenceNumber}) totaling ${this.data.settings.currencySymbol} ${totalAmount.toFixed(2)}.`
    );
    return ret;
  }

  // ---- Mutations: Settings ----
  async updateSettings(
    patch: Partial<Omit<ShopSettings, 'updatedAt'>>,
    actor: { id: string; name: string; role: UserRole }
  ): Promise<ShopSettings> {
    this.data.settings = {
      ...this.data.settings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.persistTab('Settings');
    await this.logAudit(actor, 'SETTINGS_UPDATED', 'SETTINGS', `Updated shop profile (${this.data.settings.shopName}, ${this.data.settings.currency}).`);
    return this.data.settings;
  }
}

export const store = new ErpStore();
