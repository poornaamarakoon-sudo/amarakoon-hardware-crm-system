import React from 'react';
import { Printer, ReceiptText, FileText, X } from 'lucide-react';
import type { SaleRecord, ShopSettings } from '../types';
import { formatCurrency, formatDate } from '../utils/format';
import { Button } from './ui/Primitives';

export function PrintPreviewModal({
  sale,
  settings,
  mode,
  onModeChange,
  onClose,
}: {
  sale: SaleRecord | null;
  settings: ShopSettings;
  mode: 'a4' | 'thermal';
  onModeChange: (m: 'a4' | 'thermal') => void;
  onClose: () => void;
}) {
  if (!sale) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/50 backdrop-blur-[1px] overflow-y-auto print-sheet">
      {/* Toolbar hidden on print */}
      <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-3 bg-white border-b border-slate-200">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-900 font-mono">
            {sale.invoiceNumber}
          </span>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onModeChange('a4')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'a4' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              A4 Tax Invoice
            </button>
            <button
              type="button"
              onClick={() => onModeChange('thermal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'thermal' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <ReceiptText className="w-3.5 h-3.5" />
              80mm Thermal Receipt
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" />
            Print {mode === 'a4' ? 'Invoice' : 'Receipt'}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-4 h-4" />
            Close
          </Button>
        </div>
      </div>

      {/* Document Canvas */}
      <div className="flex-1 py-8 px-4 print:p-0">
        {mode === 'a4' ? (
          <div className="print-sheet mx-auto max-w-[210mm] bg-white border border-slate-200 shadow-sm p-10 text-slate-900">
            <div className="flex items-start justify-between gap-8 pb-6 border-b border-slate-200">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {settings.shopName}
                </h1>
                <p className="text-xs text-slate-500 mt-1">{settings.receiptHeader}</p>
                <div className="mt-3 text-xs text-slate-600 space-y-0.5">
                  <p>{settings.address}</p>
                  <p>Tel: {settings.phone} · Email: {settings.email}</p>
                  {settings.taxId && <p className="font-mono">Tax ID / TIN: {settings.taxId}</p>}
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs font-semibold text-amber-700 tracking-wide">TAX INVOICE</p>
                <p className="text-lg font-mono font-semibold text-slate-900 mt-1">
                  {sale.invoiceNumber}
                </p>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  Date: {formatDate(sale.saleDate)}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Status: <span className="font-semibold text-slate-900">{sale.paymentStatus}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 py-5 text-xs">
              <div>
                <p className="text-slate-500 font-medium mb-1">Bill To</p>
                <p className="text-sm font-semibold text-slate-900">{sale.customerName}</p>
                <p className="text-slate-500 font-mono mt-0.5">Customer ID: {sale.customerId}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-500 font-medium mb-1">Payment Details</p>
                <p className="text-slate-800">Method: {sale.paymentMethod}</p>
                <p className="text-slate-500 mt-0.5">Issued by: {sale.createdBy}</p>
              </div>
            </div>

            <table className="w-full text-xs border-collapse mt-2">
              <thead>
                <tr className="border-y border-slate-300 text-left text-slate-600">
                  <th className="py-2.5 pr-3 font-semibold">#</th>
                  <th className="py-2.5 pr-3 font-semibold">Item &amp; Brand</th>
                  <th className="py-2.5 pr-3 font-semibold">Batch</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Unit Price</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sale.items.map((line, i) => (
                  <tr key={`${line.itemId}-${line.batchId}-${i}`}>
                    <td className="py-2.5 pr-3 font-mono text-slate-500">{i + 1}</td>
                    <td className="py-2.5 pr-3">
                      <span className="font-medium text-slate-900">{line.itemName}</span>
                      <span className="block text-[11px] text-slate-500">
                        {line.brandName} · {line.unit}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600">{line.batchNumber}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{line.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(line.unitPrice, settings)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono font-medium tabular-nums">
                      {formatCurrency(line.lineTotal, settings)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 flex justify-end">
              <div className="w-72 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatCurrency(sale.subtotal, settings)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(sale.discount, settings)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax ({sale.taxRate}%)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(sale.taxAmount, settings)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-300">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">{formatCurrency(sale.grandTotal, settings)}</span>
                </div>
                <div className="flex justify-between text-slate-700 pt-1">
                  <span>Amount Paid</span>
                  <span className="font-mono tabular-nums">{formatCurrency(sale.amountPaid, settings)}</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>Balance Due</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(sale.remainingBalance, settings)}
                  </span>
                </div>
              </div>
            </div>

            {sale.notes && (
              <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">Notes: </span>
                {sale.notes}
              </div>
            )}

            <div className="mt-10 pt-4 border-t border-slate-200 flex items-end justify-between text-[11px] text-slate-500">
              <p className="max-w-md">{settings.receiptFooter}</p>
              <div className="text-right">
                <div className="w-40 border-b border-slate-400 mb-1" />
                <span>Authorized Signature</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="print-sheet print-thermal mx-auto w-[80mm] bg-white border border-slate-200 shadow-sm p-5 font-mono text-[11px] text-slate-900">
            <div className="text-center pb-3 border-b border-dashed border-slate-400">
              <p className="text-sm font-bold">{settings.shopName}</p>
              <p className="text-[10px] text-slate-600 mt-0.5">{settings.receiptHeader}</p>
              <p className="text-[10px] mt-1">{settings.address}</p>
              <p className="text-[10px]">Tel: {settings.phone}</p>
              {settings.taxId && <p className="text-[10px]">TIN: {settings.taxId}</p>}
            </div>

            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-0.5 text-[10px]">
              <div className="flex justify-between">
                <span>Invoice:</span>
                <span className="font-semibold">{sale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>Date:</span>
                <span>{formatDate(sale.saleDate)}</span>
              </div>
              <div className="flex justify-between">
                <span>Customer:</span>
                <span className="truncate max-w-[44mm]">{sale.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span>Cashier:</span>
                <span>{sale.createdBy}</span>
              </div>
            </div>

            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-2">
              {sale.items.map((line, i) => (
                <div key={`${line.itemId}-${i}`}>
                  <p className="font-semibold leading-tight">
                    {line.brandName} {line.itemName}
                  </p>
                  <div className="flex justify-between text-[10px] text-slate-700 mt-0.5">
                    <span>
                      {line.quantity} × {line.unitPrice.toFixed(2)} ({line.batchNumber})
                    </span>
                    <span className="tabular-nums">{line.lineTotal.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[10px]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">{sale.subtotal.toFixed(2)}</span>
              </div>
              {sale.discount > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span className="tabular-nums">-{sale.discount.toFixed(2)}</span>
                </div>
              )}
              {sale.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span>Tax ({sale.taxRate}%)</span>
                  <span className="tabular-nums">{sale.taxAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs font-bold pt-1">
                <span>TOTAL ({settings.currency})</span>
                <span className="tabular-nums">{sale.grandTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between pt-0.5">
                <span>Paid ({sale.paymentMethod})</span>
                <span className="tabular-nums">{sale.amountPaid.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Balance</span>
                <span className="tabular-nums">{sale.remainingBalance.toFixed(2)}</span>
              </div>
            </div>

            <div className="pt-3 text-center text-[10px] text-slate-600 leading-snug">
              <p>{settings.receiptFooter}</p>
              <p className="mt-2 font-semibold text-slate-800">*** THANK YOU ***</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
