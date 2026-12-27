import type {
  AuthStateResponse,
  BatchRecord,
  BootstrapPayload,
  CustomerRecord,
  DashboardSummary,
  ExpenseRecord,
  ItemRecord,
  PurchaseRecord,
  ReturnRecord,
  SaleRecord,
  SettlementRecord,
  ShopSettings,
  StaffUser,
  SupplierRecord,
} from '../types';

// Hold Bearer session token strictly in memory (never in localStorage/sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  authStatus: () => request<AuthStateResponse>('/api/auth/status'),
  setupAdmin: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: StaffUser }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: StaffUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  bootstrap: () => request<BootstrapPayload>('/api/bootstrap'),
  dashboard: () => request<DashboardSummary>('/api/dashboard'),

  createItem: (payload: Partial<ItemRecord>) =>
    request<ItemRecord>('/api/items', { method: 'POST', body: JSON.stringify(payload) }),
  updateItem: (id: string, payload: Partial<ItemRecord>) =>
    request<ItemRecord>(`/api/items/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteItem: (id: string) =>
    request<{ ok: boolean }>(`/api/items/${id}`, { method: 'DELETE' }),

  createBatch: (payload: {
    itemId: string;
    batchNumber: string;
    supplierId: string;
    purchaseDate: string;
    manufacturingDate: string;
    expiryDate: string;
    initialQuantity: number;
    unitCost: number;
  }) => request<BatchRecord>('/api/batches', { method: 'POST', body: JSON.stringify(payload) }),
  adjustBatch: (id: string, payload: { delta: number; reason: string }) =>
    request<BatchRecord>(`/api/batches/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createCustomer: (payload: Partial<CustomerRecord>) =>
    request<CustomerRecord>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id: string, payload: Partial<CustomerRecord>) =>
    request<CustomerRecord>(`/api/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCustomer: (id: string) =>
    request<{ ok: boolean }>(`/api/customers/${id}`, { method: 'DELETE' }),

  createSupplier: (payload: Partial<SupplierRecord>) =>
    request<SupplierRecord>('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id: string, payload: Partial<SupplierRecord>) =>
    request<SupplierRecord>(`/api/suppliers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSupplier: (id: string) =>
    request<{ ok: boolean }>(`/api/suppliers/${id}`, { method: 'DELETE' }),

  createSale: (payload: {
    customerId: string;
    saleDate: string;
    items: Array<{ itemId: string; batchId?: string; quantity: number; unitPrice: number }>;
    discount: number;
    taxRate: number;
    amountPaid: number;
    paymentMethod: SaleRecord['paymentMethod'];
    notes: string;
  }) => request<SaleRecord>('/api/sales', { method: 'POST', body: JSON.stringify(payload) }),

  createPurchase: (payload: {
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
  }) => request<PurchaseRecord>('/api/purchases', { method: 'POST', body: JSON.stringify(payload) }),
  receivePurchase: (id: string, supplierInvoiceNo: string) =>
    request<PurchaseRecord>(`/api/purchases/${id}/receive`, {
      method: 'POST',
      body: JSON.stringify({ supplierInvoiceNo }),
    }),

  createExpense: (payload: {
    date: string;
    category: ExpenseRecord['category'];
    amount: number;
    paymentMethod: ExpenseRecord['paymentMethod'];
    paidTo: string;
    notes: string;
  }) => request<ExpenseRecord>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  deleteExpense: (id: string) =>
    request<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' }),

  createSettlement: (payload: {
    date: string;
    type: SettlementRecord['type'];
    partyId: string;
    referenceId: string;
    amount: number;
    paymentMethod: SettlementRecord['paymentMethod'];
    notes: string;
  }) =>
    request<SettlementRecord>('/api/settlements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createReturn: (payload: {
    date: string;
    type: ReturnRecord['type'];
    referenceId: string;
    partyId: string;
    items: Array<{ itemId: string; batchId: string; quantity: number; unitPrice: number }>;
    refundMethod: ReturnRecord['refundMethod'];
    reason: string;
  }) => request<ReturnRecord>('/api/returns', { method: 'POST', body: JSON.stringify(payload) }),

  createStaff: (payload: { name: string; email: string; role: 'Admin' | 'Cashier'; password: string }) =>
    request<StaffUser>('/api/staff', { method: 'POST', body: JSON.stringify(payload) }),
  updateStaff: (id: string, payload: { name?: string; role?: 'Admin' | 'Cashier'; active?: boolean; password?: string }) =>
    request<StaffUser>(`/api/staff/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  updateSettings: (payload: Partial<ShopSettings>) =>
    request<ShopSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  initSheets: () =>
    request<{ ok: boolean; created: string[]; existing: string[]; sheetsStatus: AuthStateResponse['sheetsStatus'] }>(
      '/api/sheets/init',
      { method: 'POST' }
    ),
  syncSheets: () =>
    request<{ ok: boolean; sheetsStatus: AuthStateResponse['sheetsStatus'] }>('/api/sheets/sync', {
      method: 'POST',
    }),
};
