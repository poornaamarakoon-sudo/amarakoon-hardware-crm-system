export type UserRole = 'Admin' | 'Cashier';

export type PaymentMethod = 'Cash' | 'Card' | 'Bank Transfer' | 'Mobile Wallet';

export type PaymentStatus = 'Paid' | 'Partial' | 'Unpaid';

export type CustomerType = 'Walk-In' | 'Regular' | 'VIP' | 'Corporate';

export type BatchStatus = 'Active' | 'Low Stock' | 'Expiring Soon' | 'Expired' | 'Depleted';

export type PurchaseStatus = 'Ordered' | 'Received' | 'Cancelled';

export type ExpenseCategory =
  | 'Rent'
  | 'Utilities'
  | 'Salaries'
  | 'Maintenance'
  | 'Taxes'
  | 'Transport'
  | 'Packaging'
  | 'Other';

export type SettlementType = 'Customer Receipt' | 'Supplier Payment';

export type ReturnType = 'Sale Return' | 'Purchase Return';

export type AppView =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'items'
  | 'batches'
  | 'customers'
  | 'suppliers'
  | 'purchases'
  | 'expenses'
  | 'settlements'
  | 'returns'
  | 'reports'
  | 'staff'
  | 'audit'
  | 'settings';

export interface ShopSettings {
  shopName: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  currency: string;
  currencySymbol: string;
  defaultTaxRate: number;
  receiptHeader: string;
  receiptFooter: string;
  updatedAt: string;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface ItemRecord {
  id: string;
  sku: string;
  category: string;
  name: string;
  brandName: string;
  manufacturer: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  minStockThreshold: number;
  preferredSupplierId: string;
  preferredSupplierName?: string;
  hasShelfLife: boolean;
  createdAt: string;
  totalStock?: number;
  stockStatus?: 'In Stock' | 'Low Stock' | 'Out of Stock';
}

export interface BatchRecord {
  id: string;
  itemId: string;
  itemName: string;
  brandName: string;
  batchNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string;
  manufacturingDate: string;
  expiryDate: string;
  initialQuantity: number;
  remainingQuantity: number;
  unitCost: number;
  status: BatchStatus;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  dateOfBirth: string;
  gender: 'Male' | 'Female' | 'Other' | 'Not Specified';
  customerType: CustomerType;
  totalPurchases: number;
  totalPaid: number;
  outstandingBalance: number;
  notes: string;
  createdAt: string;
}

export interface SupplierRecord {
  id: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  taxNumber: string;
  totalPurchases: number;
  totalPaid: number;
  outstandingBalance: number;
  createdAt: string;
}

export interface SaleLineItem {
  itemId: string;
  itemName: string;
  brandName: string;
  unit: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export interface SaleRecord {
  id: string;
  invoiceNumber: string;
  saleDate: string;
  customerId: string;
  customerName: string;
  items: SaleLineItem[];
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  amountPaid: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface PurchaseLineItem {
  itemId: string;
  itemName: string;
  brandName: string;
  unit: string;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseRecord {
  id: string;
  poNumber: string;
  supplierInvoiceNo: string;
  supplierId: string;
  supplierName: string;
  orderDate: string;
  receivedDate: string;
  status: PurchaseStatus;
  items: PurchaseLineItem[];
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  amountPaid: number;
  remainingBalance: number;
  paymentMethod: PaymentMethod;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  paymentMethod: PaymentMethod;
  paidTo: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface SettlementRecord {
  id: string;
  date: string;
  type: SettlementType;
  partyId: string;
  partyName: string;
  referenceId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface ReturnLineItem {
  itemId: string;
  itemName: string;
  brandName: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ReturnRecord {
  id: string;
  returnNumber: string;
  date: string;
  type: ReturnType;
  referenceId: string;
  referenceNumber: string;
  partyId: string;
  partyName: string;
  items: ReturnLineItem[];
  totalAmount: number;
  refundMethod: PaymentMethod | 'Account Credit';
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: string;
  entity: string;
  details: string;
}

export interface SheetsStatus {
  mode: 'google_sheets' | 'demo_fallback';
  configured: boolean;
  missingVars: string[];
  sheetIdMasked: string | null;
  clientEmailMasked: string | null;
  tabsInitialized?: boolean;
  lastError?: string | null;
}

export interface AuthStateResponse {
  initialized: boolean;
  adminPasscodeConfigured: boolean;
  user: StaffUser | null;
  sheetsStatus: SheetsStatus;
}

export interface DashboardSummary {
  todaySales: number;
  todayProfit: number;
  monthlySales: number;
  monthlyProfit: number;
  monthlyExpenses: number;
  inventoryValue: number;
  inventoryRetailValue: number;
  totalCustomers: number;
  totalSuppliers: number;
  customerReceivables: number;
  supplierPayables: number;
  lowStockItems: ItemRecord[];
  outOfStockItems: ItemRecord[];
  expiringBatches: BatchRecord[];
  topSellingItems: Array<{
    itemId: string;
    name: string;
    brandName: string;
    category: string;
    qtySold: number;
    revenue: number;
    profit: number;
  }>;
  recentPurchases: PurchaseRecord[];
  recentItems: ItemRecord[];
  recentSales: SaleRecord[];
  dailyChart: Array<{
    date: string;
    label: string;
    sales: number;
    profit: number;
    expenses: number;
  }>;
  categoryChart: Array<{
    category: string;
    sales: number;
    profit: number;
  }>;
}

export interface BootstrapPayload {
  settings: ShopSettings;
  sheetsStatus: SheetsStatus;
  items: ItemRecord[];
  batches: BatchRecord[];
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  settlements: SettlementRecord[];
  returns: ReturnRecord[];
  staff: StaffUser[];
  auditLogs: AuditLogRecord[];
}
