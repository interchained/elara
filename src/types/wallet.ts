// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
export interface Wallet {
  id: string;
  label: string;
  type: 'bitcoin' | 'lightning' | 'ethereum' | 'interchained';
  balance: number;
  balanceUSD: number;
  address: string;
  isStaking?: boolean;
  stakingAPY?: number;
}

export interface Asset {
  symbol: string;
  name: string;
  icon: string;
  balance: number;
  balanceUSD: number;
  price: number;
  change24h: number;
  chart: number[];
}

export interface Transaction {
  id: string;
  type: 'sent' | 'received' | 'swap' | 'stake' | 'claim' | 'self';
  amount: number;
  asset: string;
  address: string;
  timestamp: Date;
  status: 'pending' | 'confirmed' | 'failed';
  fee: number;
  hash: string;
  confirmations?: number;
  memo?: string;
}

export interface StakingReward {
  date: Date;
  amount: number;
  apy: number;
}

export interface Portfolio {
  totalUSD: number;
  change24h: number;
  change24hPercent: number;
  chart: number[];
}
