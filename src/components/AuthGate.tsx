import React, { useState } from 'react';
import { HardHat, Lock, ShieldCheck, ArrowRight, Database } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { SheetsStatus, StaffUser } from '../types';
import { Button, Field, Input } from './ui/Primitives';

export function AuthGate({
  initialized,
  sheetsStatus,
  onAuthenticated,
}: {
  initialized: boolean;
  sheetsStatus: SheetsStatus;
  onAuthenticated: (user: StaffUser) => void;
}) {
  const isSetup = !initialized;
  const [name, setName] = useState('Store Administrator');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = isSetup
        ? await api.setupAdmin({ name, email, password })
        : await api.login({ email, password });
      setAuthToken(result.token);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand / Overview Panel */}
      <div className="lg:w-[46%] bg-slate-900 text-slate-100 px-8 py-12 lg:px-14 lg:py-16 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2.5 text-white">
            <div className="w-9 h-9 rounded-lg bg-amber-600 flex items-center justify-center">
              <HardHat className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-semibold tracking-tight">BuildCore Hardware ERP</span>
          </div>

          <h1 className="mt-12 text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight max-w-md [text-wrap:balance]">
            One operational ledger for your construction supply counter.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300 max-w-md">
            Manage multi-brand PVC, cement, steel, paint, and sealant stock with FEFO batch tracking, counter POS receipts, supplier payables, customer credit, and financial reporting.
          </p>

          <div className="mt-10 pt-8 border-t border-slate-800 space-y-4 max-w-md">
            <div className="flex items-start gap-3">
              <Database className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">Google Sheets Database Ready</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {sheetsStatus.configured
                    ? 'Connected via server-side Service Account credentials.'
                    : 'Running on pre-loaded construction sample data until your Google Sheet secrets are configured.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">Server-Verified Roles & Audit Trail</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Separate Admin and Cashier access with hashed credentials and immutable action logging.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-12 text-xs text-slate-500">
          Default currency: Sri Lankan Rupee (LKR) · Configurable in Settings
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold mb-2">
            <Lock className="w-3.5 h-3.5" />
            <span>{isSetup ? 'First-Run Administrator Setup' : 'Staff Sign In'}</span>
          </div>
          <h2 className="text-xl font-semibold text-slate-900">
            {isSetup ? 'Create your Admin account' : 'Sign in to workspace'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {isSetup
              ? 'Claim the initial administrator password to unlock your hardware ERP and add cashier staff later.'
              : 'Enter your assigned staff email and password to access the dashboard.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {isSetup && (
              <Field label="Full name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Poorna Amarakoon"
                  required
                />
              </Field>
            )}
            <Field label="Email address">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@yourshop.lk"
                autoComplete="username"
                required
              />
            </Field>
            <Field
              label="Password"
              hint={isSetup ? 'Minimum 6 characters. Stored as a salted scrypt hash on the server.' : undefined}
            >
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                required
                minLength={isSetup ? 6 : 1}
              />
            </Field>

            {error && (
              <div className="px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full py-2.5"
              disabled={submitting}
            >
              <span>
                {submitting
                  ? isSetup
                    ? 'Creating Admin Account...'
                    : 'Signing in...'
                  : isSetup
                  ? 'Initialize & Open Dashboard'
                  : 'Sign In'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          {!isSetup && (
            <p className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
              Need a cashier account or password reset? Ask an Administrator to update Staff &amp; Roles.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
