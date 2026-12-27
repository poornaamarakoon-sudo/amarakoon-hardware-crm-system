import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  hashPassword,
  signSessionToken,
  verifyEnvPasscode,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from './server/auth';
import { getSheetsStatus } from './server/sheetsAdapter';
import { store } from './server/store';

interface AuthedRequest extends Request {
  user?: SessionPayload;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Security headers (iframe-safe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

const getActor = (req: AuthedRequest) => ({
  id: req.user?.sub || 'USR-UNKNOWN',
  name: req.user?.name || 'Unknown',
  role: req.user?.role || 'Cashier',
});

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'Admin') {
    res.status(403).json({ error: 'Admin permission is required for this action.' });
    return;
  }
  next();
}

function handleError(res: Response, err: unknown): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: err.issues[0]?.message || 'Invalid request input.',
    });
    return;
  }
  const message = err instanceof Error ? err.message : 'Server error occurred.';
  res.status(400).json({ error: message });
}

// ---------- Auth Endpoints ----------
app.get('/api/auth/status', async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const adminPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const payload = verifySessionToken(token);
    const activeUser = payload
      ? {
          id: payload.sub,
          email: payload.email,
          name: payload.name,
          role: payload.role,
          active: true,
          createdAt: '',
        }
      : null;

    res.json({
      initialized: store.hasAdminAccount() || adminPasscodeConfigured,
      adminPasscodeConfigured,
      user: activeUser,
      sheetsStatus: getSheetsStatus(),
    });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/auth/setup', async (req: Request, res: Response) => {
  try {
    await store.ensureLoaded();
    if (store.hasAdminAccount() || process.env.ADMIN_PASSCODE?.trim()) {
      res.status(409).json({ error: 'Administrator account is already configured.' });
      return;
    }
    const schema = z.object({
      name: z.string().min(2).max(80),
      email: z.string().email().max(120),
      password: z.string().min(6).max(128),
    });
    const body = schema.parse(req.body);
    const user = await store.createStaff({
      name: body.name,
      email: body.email,
      role: 'Admin',
      passwordHash: hashPassword(body.password),
      actor: { id: 'SYSTEM', name: body.name, role: 'Admin' },
    });
    const token = signSessionToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      email: z.string().min(2).max(120),
      password: z.string().min(1).max(128),
    });
    const body = schema.parse(req.body);
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';

    // Env ADMIN_PASSCODE override takes precedence for admin login
    if (envPasscode && verifyEnvPasscode(body.password, envPasscode)) {
      const existing = store.findStaffByEmail(body.email);
      const userObj = existing
        ? {
            id: existing.id,
            name: existing.name,
            email: existing.email,
            role: 'Admin' as const,
            active: true,
            createdAt: existing.createdAt,
          }
        : {
            id: 'USR-ENV-ADMIN',
            name: 'Administrator',
            email: body.email.trim().toLowerCase(),
            role: 'Admin' as const,
            active: true,
            createdAt: new Date().toISOString(),
          };
      const token = signSessionToken(userObj);
      res.json({ token, user: userObj });
      return;
    }

    const staff = store.findStaffByEmail(body.email);
    if (!staff || !staff.active || !verifyPassword(body.password, staff.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    await store.recordLogin(staff.id);
    const { passwordHash: _ph, ...pub } = staff;
    const token = signSessionToken(pub);
    res.json({ token, user: pub });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// ---------- Hydrated Bootstrap & Dashboard ----------
app.get('/api/bootstrap', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    res.json(store.getBootstrap(req.user!.role));
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/dashboard', requireAuth, async (_req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    res.json(store.getDashboardSummary());
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Items ----------
const itemSchema = z.object({
  sku: z.string().min(1).max(60),
  category: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  brandName: z.string().min(1).max(80),
  manufacturer: z.string().max(100).default(''),
  unit: z.string().min(1).max(40),
  purchasePrice: z.number().min(0),
  sellingPrice: z.number().min(0),
  minStockThreshold: z.number().min(0),
  preferredSupplierId: z.string().max(60).default(''),
  hasShelfLife: z.boolean().default(false),
});

app.get('/api/items', requireAuth, async (_req, res) => {
  await store.ensureLoaded();
  res.json(store.getItems());
});

app.post('/api/items', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const data = itemSchema.parse(req.body);
    const created = await store.createItem(data, getActor(req));
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err);
  }
});

app.put('/api/items/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const data = itemSchema.partial().parse(req.body);
    const updated = await store.updateItem(String(req.params.id), data, getActor(req));
    res.json(updated);
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/items/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    await store.deleteItem(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Batches ----------
app.get('/api/batches', requireAuth, async (_req, res) => {
  await store.ensureLoaded();
  res.json(store.getBatches());
});

app.post('/api/batches', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      itemId: z.string().min(1),
      batchNumber: z.string().min(1).max(60),
      supplierId: z.string().default(''),
      purchaseDate: z.string().min(4),
      manufacturingDate: z.string().default(''),
      expiryDate: z.string().default(''),
      initialQuantity: z.number().positive(),
      unitCost: z.number().min(0),
    });
    const data = schema.parse(req.body);
    const batch = await store.createBatch(data, getActor(req));
    res.status(201).json(batch);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/batches/:id/adjust', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      delta: z.number().refine((v) => v !== 0, 'Adjustment delta cannot be zero'),
      reason: z.string().min(2).max(200),
    });
    const data = schema.parse(req.body);
    const batch = await store.adjustBatchStock(String(req.params.id), data.delta, data.reason, getActor(req));
    res.json(batch);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Customers ----------
const customerSchema = z.object({
  name: z.string().min(1).max(140),
  phone: z.string().max(40).default(''),
  email: z.string().max(120).default(''),
  address: z.string().max(240).default(''),
  dateOfBirth: z.string().max(20).default(''),
  gender: z.enum(['Male', 'Female', 'Other', 'Not Specified']).default('Not Specified'),
  customerType: z.enum(['Walk-In', 'Regular', 'VIP', 'Corporate']).default('Regular'),
  notes: z.string().max(400).default(''),
});

app.get('/api/customers', requireAuth, async (_req, res) => {
  await store.ensureLoaded();
  res.json(store.getCustomers());
});

app.post('/api/customers', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const data = customerSchema.parse(req.body);
    const created = await store.createCustomer(data, getActor(req));
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err);
  }
});

app.put('/api/customers/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const data = customerSchema.partial().parse(req.body);
    const updated = await store.updateCustomer(String(req.params.id), data, getActor(req));
    res.json(updated);
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/customers/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    await store.deleteCustomer(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Suppliers ----------
const supplierSchema = z.object({
  companyName: z.string().min(1).max(160),
  contactPerson: z.string().max(120).default(''),
  phone: z.string().max(40).default(''),
  email: z.string().max(120).default(''),
  address: z.string().max(240).default(''),
  taxNumber: z.string().max(80).default(''),
});

app.get('/api/suppliers', requireAuth, async (_req, res) => {
  await store.ensureLoaded();
  res.json(store.getSuppliers());
});

app.post('/api/suppliers', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const data = supplierSchema.parse(req.body);
    const created = await store.createSupplier(data, getActor(req));
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err);
  }
});

app.put('/api/suppliers/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const data = supplierSchema.partial().parse(req.body);
    const updated = await store.updateSupplier(String(req.params.id), data, getActor(req));
    res.json(updated);
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/suppliers/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    await store.deleteSupplier(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Sales (POS) ----------
app.post('/api/sales', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      customerId: z.string().min(1),
      saleDate: z.string().min(4),
      items: z
        .array(
          z.object({
            itemId: z.string().min(1),
            batchId: z.string().optional(),
            quantity: z.number().positive(),
            unitPrice: z.number().min(0),
          })
        )
        .min(1),
      discount: z.number().min(0).default(0),
      taxRate: z.number().min(0).max(100).default(0),
      amountPaid: z.number().min(0).default(0),
      paymentMethod: z.enum(['Cash', 'Card', 'Bank Transfer', 'Mobile Wallet']),
      notes: z.string().max(400).default(''),
    });
    const data = schema.parse(req.body);
    const sale = await store.createSale(data, getActor(req));
    res.status(201).json(sale);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Purchases ----------
app.post('/api/purchases', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      supplierId: z.string().min(1),
      supplierInvoiceNo: z.string().max(80).default(''),
      orderDate: z.string().min(4),
      status: z.enum(['Ordered', 'Received']).default('Received'),
      items: z
        .array(
          z.object({
            itemId: z.string().min(1),
            batchNumber: z.string().max(60).default(''),
            manufacturingDate: z.string().default(''),
            expiryDate: z.string().default(''),
            quantity: z.number().positive(),
            unitCost: z.number().min(0),
          })
        )
        .min(1),
      taxAmount: z.number().min(0).default(0),
      amountPaid: z.number().min(0).default(0),
      paymentMethod: z.enum(['Cash', 'Card', 'Bank Transfer', 'Mobile Wallet']),
      notes: z.string().max(400).default(''),
    });
    const data = schema.parse(req.body);
    const po = await store.createPurchase(data, getActor(req));
    res.status(201).json(po);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/purchases/:id/receive', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      supplierInvoiceNo: z.string().max(80).default(''),
    });
    const data = schema.parse(req.body);
    const po = await store.receivePurchase(String(req.params.id), data.supplierInvoiceNo, getActor(req));
    res.json(po);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Expenses ----------
app.post('/api/expenses', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      date: z.string().min(4),
      category: z.enum(['Rent', 'Utilities', 'Salaries', 'Maintenance', 'Taxes', 'Transport', 'Packaging', 'Other']),
      amount: z.number().positive(),
      paymentMethod: z.enum(['Cash', 'Card', 'Bank Transfer', 'Mobile Wallet']),
      paidTo: z.string().min(1).max(160),
      notes: z.string().max(400).default(''),
    });
    const data = schema.parse(req.body);
    const expense = await store.createExpense(data, getActor(req));
    res.status(201).json(expense);
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/expenses/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    await store.deleteExpense(String(req.params.id), getActor(req));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Settlements ----------
app.post('/api/settlements', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      date: z.string().min(4),
      type: z.enum(['Customer Receipt', 'Supplier Payment']),
      partyId: z.string().min(1),
      referenceId: z.string().max(80).default(''),
      amount: z.number().positive(),
      paymentMethod: z.enum(['Cash', 'Card', 'Bank Transfer', 'Mobile Wallet']),
      notes: z.string().max(400).default(''),
    });
    const data = schema.parse(req.body);
    if (data.type === 'Supplier Payment' && req.user!.role !== 'Admin') {
      res.status(403).json({ error: 'Only Admins can record supplier payouts.' });
      return;
    }
    const created = await store.createSettlement(data, getActor(req));
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Returns ----------
app.post('/api/returns', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      date: z.string().min(4),
      type: z.enum(['Sale Return', 'Purchase Return']),
      referenceId: z.string().min(1).max(80),
      partyId: z.string().min(1),
      items: z
        .array(
          z.object({
            itemId: z.string().min(1),
            batchId: z.string().min(1),
            quantity: z.number().positive(),
            unitPrice: z.number().min(0),
          })
        )
        .min(1),
      refundMethod: z.enum(['Cash', 'Card', 'Bank Transfer', 'Mobile Wallet', 'Account Credit']),
      reason: z.string().min(2).max(400),
    });
    const data = schema.parse(req.body);
    const created = await store.createReturn(data, getActor(req));
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Staff & Roles ----------
app.post('/api/staff', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      name: z.string().min(2).max(80),
      email: z.string().email().max(120),
      role: z.enum(['Admin', 'Cashier']),
      password: z.string().min(6).max(128),
    });
    const data = schema.parse(req.body);
    const created = await store.createStaff({
      name: data.name,
      email: data.email,
      role: data.role,
      passwordHash: hashPassword(data.password),
      actor: getActor(req),
    });
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err);
  }
});

app.put('/api/staff/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      name: z.string().min(2).max(80).optional(),
      role: z.enum(['Admin', 'Cashier']).optional(),
      active: z.boolean().optional(),
      password: z.string().min(6).max(128).optional(),
    });
    const data = schema.parse(req.body);
    const updated = await store.updateStaff(
      String(req.params.id),
      {
        name: data.name,
        role: data.role,
        active: data.active,
        passwordHash: data.password ? hashPassword(data.password) : undefined,
      },
      getActor(req)
    );
    res.json(updated);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Settings & Google Sheets ----------
app.put('/api/settings', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    await store.ensureLoaded();
    const schema = z.object({
      shopName: z.string().min(1).max(140).optional(),
      address: z.string().max(240).optional(),
      phone: z.string().max(60).optional(),
      email: z.string().max(120).optional(),
      taxId: z.string().max(80).optional(),
      currency: z.string().min(1).max(10).optional(),
      currencySymbol: z.string().min(1).max(10).optional(),
      defaultTaxRate: z.number().min(0).max(100).optional(),
      receiptHeader: z.string().max(300).optional(),
      receiptFooter: z.string().max(500).optional(),
    });
    const data = schema.parse(req.body);
    const updated = await store.updateSettings(data, getActor(req));
    res.json(updated);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/sheets/init', requireAuth, requireAdmin, async (_req: AuthedRequest, res: Response) => {
  try {
    const result = await store.initializeWorkbook(true);
    res.json({ ok: true, ...result, sheetsStatus: getSheetsStatus() });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/sheets/sync', requireAuth, requireAdmin, async (_req: AuthedRequest, res: Response) => {
  try {
    await store.syncFromSheets();
    res.json({ ok: true, sheetsStatus: getSheetsStatus() });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Vite / Static Serving ----------
async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BuildCore Hardware ERP running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
