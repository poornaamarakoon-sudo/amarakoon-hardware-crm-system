import crypto from 'node:crypto';
import { google } from 'googleapis';
import type { SheetsStatus } from '../src/types';

export const SHEET_TABS = {
  Settings: [
    'key',
    'value',
  ],
  Staff: [
    'id',
    'name',
    'email',
    'role',
    'active',
    'passwordHash',
    'createdAt',
    'lastLoginAt',
  ],
  Items: [
    'id',
    'sku',
    'category',
    'name',
    'brandName',
    'manufacturer',
    'unit',
    'purchasePrice',
    'sellingPrice',
    'minStockThreshold',
    'preferredSupplierId',
    'hasShelfLife',
    'createdAt',
  ],
  Batches: [
    'id',
    'itemId',
    'itemName',
    'brandName',
    'batchNumber',
    'supplierId',
    'supplierName',
    'purchaseDate',
    'manufacturingDate',
    'expiryDate',
    'initialQuantity',
    'remainingQuantity',
    'unitCost',
  ],
  Customers: [
    'id',
    'name',
    'phone',
    'email',
    'address',
    'dateOfBirth',
    'gender',
    'customerType',
    'notes',
    'createdAt',
  ],
  Suppliers: [
    'id',
    'companyName',
    'contactPerson',
    'phone',
    'email',
    'address',
    'taxNumber',
    'createdAt',
  ],
  Sales: [
    'id',
    'invoiceNumber',
    'saleDate',
    'customerId',
    'customerName',
    'itemsJson',
    'subtotal',
    'discount',
    'taxRate',
    'taxAmount',
    'grandTotal',
    'amountPaid',
    'remainingBalance',
    'paymentStatus',
    'paymentMethod',
    'notes',
    'createdBy',
    'createdAt',
  ],
  Purchases: [
    'id',
    'poNumber',
    'supplierInvoiceNo',
    'supplierId',
    'supplierName',
    'orderDate',
    'receivedDate',
    'status',
    'itemsJson',
    'subtotal',
    'taxAmount',
    'grandTotal',
    'amountPaid',
    'remainingBalance',
    'paymentMethod',
    'notes',
    'createdBy',
    'createdAt',
  ],
  Expenses: [
    'id',
    'date',
    'category',
    'amount',
    'paymentMethod',
    'paidTo',
    'notes',
    'createdBy',
    'createdAt',
  ],
  Settlements: [
    'id',
    'date',
    'type',
    'partyId',
    'partyName',
    'referenceId',
    'amount',
    'paymentMethod',
    'notes',
    'createdBy',
    'createdAt',
  ],
  Returns: [
    'id',
    'returnNumber',
    'date',
    'type',
    'referenceId',
    'referenceNumber',
    'partyId',
    'partyName',
    'itemsJson',
    'totalAmount',
    'refundMethod',
    'reason',
    'createdBy',
    'createdAt',
  ],
  AuditLogs: [
    'id',
    'timestamp',
    'userId',
    'userName',
    'userRole',
    'action',
    'entity',
    'details',
  ],
} as const;

export type SheetTabName = keyof typeof SHEET_TABS;

const REQUIRED_VARS = [
  'GOOGLE_PROJECT_ID',
  'GOOGLE_CLIENT_EMAIL',
  'GOOGLE_PRIVATE_KEY',
  'GOOGLE_SHEET_ID',
] as const;

function maskValue(value: string | undefined, keepPrefix = 4, keepSuffix = 4): string | null {
  if (!value) return null;
  if (value.length <= keepPrefix + keepSuffix + 2) return '***';
  return `${value.slice(0, keepPrefix)}…${value.slice(-keepSuffix)}`;
}

export function sanitizeSheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '0';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function normalizePrivateKey(rawInput: string): { pem: string; error: string | null } {
  let key = (rawInput || '').trim();
  if (!key) return { pem: '', error: null };

  // Handle entire Service Account JSON pasted into GOOGLE_PRIVATE_KEY
  if (key.startsWith('{') && key.includes('private_key')) {
    try {
      const parsed = JSON.parse(key) as { private_key?: unknown };
      if (typeof parsed.private_key === 'string') {
        key = parsed.private_key.trim();
      }
    } catch {
      // Continue with fallback string cleanup
    }
  }

  // Strip surrounding quotes if present (e.g. from .env copy/paste)
  for (let i = 0; i < 2; i++) {
    if (
      (key.startsWith('"') && key.endsWith('"')) ||
      (key.startsWith("'") && key.endsWith("'"))
    ) {
      key = key.slice(1, -1).trim();
    }
  }

  // Remove trailing comma if copied directly from JSON
  if (key.endsWith(',')) {
    key = key.slice(0, -1).trim();
    if (key.startsWith('"') && key.endsWith('"')) {
      key = key.slice(1, -1).trim();
    }
  }

  // Decode escaped newline/carriage-return sequences (handles single or double escaping)
  key = key
    .replace(/\\\\r\\\\n/g, '\n')
    .replace(/\\\\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  // If the value is base64-encoded PEM, decode it
  if (!key.includes('BEGIN ') && /^[A-Za-z0-9+/=\s]+$/.test(key) && key.length > 200) {
    try {
      const decoded = Buffer.from(key.replace(/\s+/g, ''), 'base64').toString('utf8');
      if (decoded.includes('BEGIN ') && decoded.includes('PRIVATE KEY')) {
        key = decoded.trim();
      }
    } catch {
      // Leave as-is for validation error below
    }
  }

  // Re-wrap PEM header, 64-char base64 body lines, and footer cleanly
  const pemMatch = key.match(
    /-----BEGIN ([A-Z ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----/
  );
  if (pemMatch) {
    const label = pemMatch[1];
    const body = pemMatch[2].replace(/\s+/g, '');
    const wrapped = body.match(/.{1,64}/g)?.join('\n') || body;
    key = `-----BEGIN ${label}-----\n${wrapped}\n-----END ${label}-----\n`;
  }

  try {
    const keyObj = crypto.createPrivateKey({ key, format: 'pem' });
    const pkcs8Pem = keyObj.export({ format: 'pem', type: 'pkcs8' }).toString();
    return { pem: pkcs8Pem, error: null };
  } catch {
    return {
      pem: '',
      error:
        'GOOGLE_PRIVATE_KEY is not a valid PEM private key. Paste the exact "private_key" value from your Google Service Account JSON file (including -----BEGIN PRIVATE KEY----- and -----END PRIVATE KEY-----).',
    };
  }
}

export function getSheetsConfig() {
  const projectId = process.env.GOOGLE_PROJECT_ID?.trim() || '';
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL?.trim() || '';
  const rawPrivateKey = process.env.GOOGLE_PRIVATE_KEY || '';
  const { pem: privateKey, error: keyError } = normalizePrivateKey(rawPrivateKey);
  const sheetId = process.env.GOOGLE_SHEET_ID?.trim() || '';

  const missingVars: string[] = [];
  if (!projectId) missingVars.push('GOOGLE_PROJECT_ID');
  if (!clientEmail) missingVars.push('GOOGLE_CLIENT_EMAIL');
  if (!rawPrivateKey.trim()) missingVars.push('GOOGLE_PRIVATE_KEY');
  if (!sheetId) missingVars.push('GOOGLE_SHEET_ID');

  return {
    projectId,
    clientEmail,
    privateKey,
    sheetId,
    keyError,
    configured: missingVars.length === 0 && !keyError,
    hasAllVars: missingVars.length === 0,
    missingVars,
  };
}

let cachedClient: ReturnType<typeof google.sheets> | null = null;
let lastKeyFingerprint = '';
let lastErrorMessage: string | null = null;
let tabsInitializedFlag = false;

export function setSheetsLastError(msg: string | null): void {
  lastErrorMessage = msg;
}

export function getSheetsStatus(): SheetsStatus {
  const cfg = getSheetsConfig();
  return {
    mode: cfg.configured && !lastErrorMessage ? 'google_sheets' : 'demo_fallback',
    configured: cfg.configured,
    missingVars: [...REQUIRED_VARS].filter((k) => cfg.missingVars.includes(k)),
    sheetIdMasked: maskValue(cfg.sheetId, 6, 4),
    clientEmailMasked: cfg.clientEmail
      ? cfg.clientEmail.replace(/(.{3}).*(@.*)/, '$1…$2')
      : null,
    tabsInitialized: tabsInitializedFlag,
    lastError: cfg.keyError || lastErrorMessage,
  };
}

function getSheetsClient() {
  const cfg = getSheetsConfig();
  if (cfg.keyError) {
    lastErrorMessage = cfg.keyError;
    throw new Error(cfg.keyError);
  }
  if (!cfg.configured) {
    throw new Error('Google Sheets Service Account credentials are not configured.');
  }
  const keyHash = crypto.createHash('sha256').update(cfg.privateKey).digest('hex').slice(0, 12);
  const fingerprint = `${cfg.projectId}:${cfg.clientEmail}:${cfg.sheetId}:${keyHash}`;
  if (!cachedClient || lastKeyFingerprint !== fingerprint) {
    const auth = new google.auth.JWT({
      email: cfg.clientEmail,
      key: cfg.privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    cachedClient = google.sheets({ version: 'v4', auth });
    lastKeyFingerprint = fingerprint;
  }
  return { client: cachedClient, sheetId: cfg.sheetId };
}

export async function ensureWorkbookTabs(): Promise<{ created: string[]; existing: string[] }> {
  const { client, sheetId } = getSheetsClient();
  const meta = await client.spreadsheets.get({ spreadsheetId: sheetId });
  const existingTitles = new Set(
    (meta.data.sheets || []).map((s) => s.properties?.title || '').filter(Boolean)
  );

  const tabNames = Object.keys(SHEET_TABS) as SheetTabName[];
  const toCreate = tabNames.filter((t) => !existingTitles.has(t));

  if (toCreate.length > 0) {
    await client.spreadsheets.batchUpdate({
      spreadsheetId: sheetId,
      requestBody: {
        requests: toCreate.map((title) => ({
          addSheet: {
            properties: { title },
          },
        })),
      },
    });
  }

  // Ensure header rows exist on all tabs
  for (const tab of tabNames) {
    const headers = [...SHEET_TABS[tab]];
    const current = await client.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `${tab}!A1:Z1`,
    });
    const firstRow = current.data.values?.[0] || [];
    if (firstRow.length === 0) {
      await client.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `${tab}!A1`,
        valueInputOption: 'RAW',
        requestBody: {
          values: [headers],
        },
      });
    }
  }

  tabsInitializedFlag = true;
  lastErrorMessage = null;
  return {
    created: toCreate,
    existing: tabNames.filter((t) => existingTitles.has(t)),
  };
}

export async function readTabRows(tab: SheetTabName): Promise<Record<string, string>[]> {
  try {
    const { client, sheetId } = getSheetsClient();
    const res = await client.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `${tab}!A:Z`,
    });
    const values = res.data.values || [];
    if (values.length <= 1) return [];
    const headers = values[0].map(String);
    lastErrorMessage = null;
    return values.slice(1).map((row) => {
      const obj: Record<string, string> = {};
      headers.forEach((header, idx) => {
        const raw = row[idx] !== undefined ? String(row[idx]) : '';
        obj[header] = raw.startsWith("'") && /^[=+\-@\t\r]/.test(raw.slice(1))
          ? raw.slice(1)
          : raw;
      });
      return obj;
    });
  } catch (err) {
    lastErrorMessage = err instanceof Error ? err.message : 'Failed to read Google Sheet';
    throw err;
  }
}

export async function replaceTabRows(
  tab: SheetTabName,
  rows: Array<Record<string, unknown>>
): Promise<void> {
  try {
    const { client, sheetId } = getSheetsClient();
    const headers = [...SHEET_TABS[tab]];
    const matrix: string[][] = [
      headers,
      ...rows.map((row) => headers.map((h) => sanitizeSheetCell(row[h]))),
    ];

    await client.spreadsheets.values.clear({
      spreadsheetId: sheetId,
      range: `${tab}!A:Z`,
    });

    await client.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `${tab}!A1`,
      valueInputOption: 'RAW',
      requestBody: {
        values: matrix,
      },
    });
    lastErrorMessage = null;
  } catch (err) {
    lastErrorMessage = err instanceof Error ? err.message : 'Failed to write Google Sheet';
    throw err;
  }
}
