// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import type { Wallet, Asset, Transaction, StakingReward, Portfolio } from '../types/wallet';

export const mockWallets: Wallet[] = [
  {
    id: '1',
    label: 'Main Wallet',
    type: 'bitcoin',
    balance: 0.0125,
    balanceUSD: 525.50,
    address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
    isStaking: false
  },
  {
    id: '2',
    label: 'Interchained Staking',
    type: 'interchained',
    balance: 1000,
    balanceUSD: 500.00,
    address: 'itc1qxyz...abc123',
    isStaking: true,
    stakingAPY: 12.5
  },
  {
    id: '3',
    label: 'Lightning Network',
    type: 'lightning',
    balance: 0.0025,
    balanceUSD: 105.00,
    address: 'lnbc1...xyz',
    isStaking: false
  }
];

export const mockAssets: Asset[] = [
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    icon: '₿',
    balance: 0.0125,
    balanceUSD: 525.50,
    price: 42040,
    change24h: 2.5,
    chart: [41500, 41600, 41800, 42000, 42200, 42100, 42040]
  },
  {
    symbol: 'ITC',
    name: 'Interchained',
    icon: '⚡',
    balance: 1000,
    balanceUSD: 500.00,
    price: 0.50,
    change24h: 5.2,
    chart: [0.45, 0.46, 0.48, 0.49, 0.51, 0.50, 0.50]
  }
  // Ethereum removed - focusing on BTC and ITC only
];

export const mockTransactions: Transaction[] = [
  {
    id: '1',
    type: 'received',
    amount: 0.005,
    asset: 'BTC',
    address: 'bc1qxy2...',
    timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000),
    status: 'confirmed',
    fee: 0.00001,
    hash: '0x123abc...'
  },
  {
    id: '2',
    type: 'sent',
    amount: 0.002,
    asset: 'BTC',
    address: 'bc1qabc...',
    timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000),
    status: 'confirmed',
    fee: 0.00002,
    hash: '0x456def...'
  },
  {
    id: '3',
    type: 'claim',
    amount: 12.5,
    asset: 'ITC',
    address: 'itc1qxyz...',
    timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    status: 'confirmed',
    fee: 0,
    hash: '0x789ghi...',
    memo: 'Staking rewards'
  }
];

export const mockStakingRewards: StakingReward[] = [
  {
    date: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    amount: 1.25,
    apy: 12.5
  },
  {
    date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    amount: 1.30,
    apy: 12.8
  },
  {
    date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    amount: 1.20,
    apy: 12.2
  }
];

export const mockPortfolio: Portfolio = {
  totalUSD: 1025.50,
  change24h: 38.75,
  change24hPercent: 3.9,
  chart: [980, 990, 1005, 1010, 1020, 1028, 1025.50]
};
