// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
const BASE = 'https://api.changenow.io/v2';
// Provide this via the VITE_CHANGENOW_API_KEY environment variable (see .env.example).
const getKey = () => (import.meta.env.VITE_CHANGENOW_API_KEY as string) || '';

export type SwapStatus =
  | 'new' | 'waiting' | 'confirming' | 'exchanging'
  | 'sending' | 'finished' | 'failed' | 'refunded' | 'expired' | 'overdue';

export interface SwapEstimate {
  fromCurrency: string;
  toCurrency: string;
  fromAmount: number;
  toAmount: number;
  transactionSpeedForecast?: string;
  rateId?: string;
}

export interface SwapTransaction {
  id: string;
  payinAddress: string;
  payinExtraId?: string;
  fromCurrency: string;
  toCurrency: string;
  fromAmount: number;
  toAmount: number;
  toAddress: string;
  status: SwapStatus;
  payinHash?: string;
  payoutHash?: string;
  validUntil?: string;
  createdAt: number;
}

export interface SwapStatusResult {
  id: string;
  status: SwapStatus;
  payinHash?: string;
  payoutHash?: string;
  amountFrom?: number;
  amountTo?: number;
}

const STORAGE_KEY = 'elara_malachi_swaps';

export const STATUS_META: Record<SwapStatus, { label: string; progress: number; terminal: boolean; pollMs: number }> = {
  new:        { label: 'Preparing your swap...',              progress: 5,   terminal: false, pollMs: 10000 },
  waiting:    { label: 'Awaiting deposit',                    progress: 15,  terminal: false, pollMs: 30000 },
  confirming: { label: 'Deposit detected — confirming...',    progress: 40,  terminal: false, pollMs: 15000 },
  exchanging: { label: 'Exchanging your crypto...',           progress: 65,  terminal: false, pollMs: 30000 },
  sending:    { label: 'Sending to your wallet...',           progress: 88,  terminal: false, pollMs: 15000 },
  finished:   { label: 'Swap complete',                       progress: 100, terminal: true,  pollMs: 0 },
  failed:     { label: 'Swap failed — contact support',       progress: 0,   terminal: true,  pollMs: 0 },
  refunded:   { label: 'Funds returned to your address',      progress: 0,   terminal: true,  pollMs: 0 },
  expired:    { label: 'Deposit window expired',              progress: 0,   terminal: true,  pollMs: 0 },
  overdue:    { label: 'Deposit arrived after rate window',   progress: 0,   terminal: true,  pollMs: 0 },
};

function headers() {
  return { 'x-changenow-api-key': getKey(), 'Content-Type': 'application/json' };
}

export async function getSwapEstimate(
  fromCurrency: string,
  toCurrency: string,
  fromAmount: number,
  fromNetwork?: string,
  toNetwork?: string
): Promise<SwapEstimate & { error?: string; needsNetwork?: boolean }> {
  const from = fromCurrency.toLowerCase();
  const to   = toCurrency.toLowerCase();
  try {
    const params = new URLSearchParams({
      fromCurrency: from,
      toCurrency:   to,
      fromAmount:   String(fromAmount),
      flow:         'standard',
    });
    if (fromNetwork) params.set('fromNetwork', fromNetwork.toLowerCase());
    if (toNetwork)   params.set('toNetwork',   toNetwork.toLowerCase());
    const res = await fetch(`${BASE}/exchange/estimated-amount?${params}`, { headers: headers() });
    const d = await res.json();
    if (!res.ok) {
      const msg = d?.message || d?.error || `HTTP ${res.status}`;
      const needsNetwork = typeof msg === 'string' && msg.toLowerCase().includes('specify network');
      return { fromCurrency: from, toCurrency: to, fromAmount, toAmount: 0, error: msg, needsNetwork };
    }
    const toAmount = d.toAmount ?? d.estimatedAmount ?? 0;
    if (!toAmount) {
      return { fromCurrency: from, toCurrency: to, fromAmount, toAmount: 0, error: d?.message || 'No rate returned' };
    }
    return {
      fromCurrency: from,
      toCurrency:   to,
      fromAmount,
      toAmount,
      transactionSpeedForecast: d.transactionSpeedForecast,
      rateId: d.rateId,
    };
  } catch (e: any) {
    return { fromCurrency: from, toCurrency: to, fromAmount, toAmount: 0, error: e?.message || 'Network error' };
  }
}

export async function getMinAmount(
  fromCurrency: string,
  toCurrency: string,
  fromNetwork?: string,
  toNetwork?: string
): Promise<number> {
  try {
    const params = new URLSearchParams({
      fromCurrency: fromCurrency.toLowerCase(),
      toCurrency:   toCurrency.toLowerCase(),
      flow:         'standard',
    });
    if (fromNetwork) params.set('fromNetwork', fromNetwork.toLowerCase());
    if (toNetwork)   params.set('toNetwork',   toNetwork.toLowerCase());
    const res = await fetch(`${BASE}/exchange/min-amount?${params}`, { headers: headers() });
    if (!res.ok) return 0;
    const d = await res.json();
    return d.minAmount ?? 0;
  } catch { return 0; }
}

export async function createSwap(
  fromCurrency: string,
  toCurrency: string,
  fromAmount: number,
  toAddress: string,
  fromNetwork?: string,
  toNetwork?: string,
  refundAddress?: string
): Promise<SwapTransaction | null> {
  const from = fromCurrency.toLowerCase();
  const to   = toCurrency.toLowerCase();
  try {
    const body: Record<string, any> = {
      fromCurrency: from, toCurrency: to, fromAmount, address: toAddress, flow: 'standard',
    };
    if (fromNetwork)   body.fromNetwork   = fromNetwork.toLowerCase();
    if (toNetwork)     body.toNetwork     = toNetwork.toLowerCase();
    if (refundAddress) body.refundAddress = refundAddress;
    const res = await fetch(`${BASE}/exchange`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    const tx: SwapTransaction = {
      id: d.id,
      payinAddress: d.payinAddress,
      payinExtraId: d.payinExtraId,
      fromCurrency: d.fromCurrency ?? fromCurrency,
      toCurrency: d.toCurrency ?? toCurrency,
      fromAmount: d.fromAmount ?? fromAmount,
      toAmount: d.toAmount ?? 0,
      toAddress,
      status: 'waiting',
      validUntil: d.validUntil,
      createdAt: Date.now(),
    };
    saveSwap(tx);
    return tx;
  } catch { return null; }
}

export async function getSwapStatus(id: string): Promise<SwapStatusResult | null> {
  try {
    const res = await fetch(`${BASE}/exchange/by-id?id=${id}`, { headers: headers() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    return {
      id: d.id,
      status: d.status as SwapStatus,
      payinHash: d.payinHash,
      payoutHash: d.payoutHash,
      amountFrom: d.amountFrom,
      amountTo: d.amountTo,
    };
  } catch { return null; }
}

export function loadSwaps(): SwapTransaction[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch { return []; }
}

export function saveSwap(tx: SwapTransaction) {
  const all = loadSwaps().filter(s => s.id !== tx.id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify([tx, ...all]));
}

export function updateSwapStatus(id: string, status: SwapStatus, extra?: Partial<SwapTransaction>) {
  const all = loadSwaps().map(s => s.id === id ? { ...s, status, ...extra } : s);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

export function getActiveSwaps(): SwapTransaction[] {
  return loadSwaps().filter(s => !STATUS_META[s.status]?.terminal);
}
