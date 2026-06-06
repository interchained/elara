// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Elara Wallet - Fee Calculation Engine
 *
 * Handles all transaction fee calculations for governance wallet funding.
 * Premium users bypass all fees.
 */

import {
  FEE_RATES,
  BTC_GOVERNANCE_ADDRESS,
  ITC_GOVERNANCE_ADDRESS,
} from "./constants";

export type CoinType = "BTC" | "ITC";

export interface FeeCalculation {
  /** Original amount user wants to send */
  originalAmount: number;

  /** Amount that will reach the recipient (FULL AMOUNT - fee is ON TOP) */
  recipientAmount: number;

  /** Fee amount going to governance wallet (ON TOP of recipient amount) */
  feeAmount: number;

  /** Total cost deducted from wallet (recipient + fee + network fee) */
  totalCost: number;

  /** Fee percentage rate applied */
  feeRate: number;

  /** Governance wallet address receiving the fee */
  governanceAddress: string;

  /** Coin type */
  coin: CoinType;

  /** Whether user has premium (no fees) */
  isPremium: boolean;

  /** @deprecated Use recipientAmount instead - kept for backwards compatibility */
  netAmount: number;
}

/**
 * Calculate transaction fee based on coin type
 *
 * @param amount - Amount to send (before fees)
 * @param coin - BTC or ITC
 * @returns Fee amount
 *
 * @example
 * calculateFee(1.0, 'BTC') // Returns 0.015 (1.5% of 1.0)
 * calculateFee(100, 'ITC')  // Returns 5.25 (5.25% of 100)
 */
export function calculateFee(amount: number, coin: CoinType): number {
  const rate = FEE_RATES[coin];
  return amount * rate;
}

/**
 * Calculate total cost including governance fee ON TOP
 *
 * @param amount - Amount recipient will receive
 * @param coin - BTC or ITC
 * @returns Total cost (amount + governance fee)
 *
 * @example
 * calculateTotalCost(1.0, 'BTC') // Returns 1.015 (1.0 + 1.5%)
 * calculateTotalCost(100, 'ITC')  // Returns 105.25 (100 + 5.25%)
 */
export function calculateTotalCost(amount: number, coin: CoinType): number {
  return amount + calculateFee(amount, coin);
}

/**
 * @deprecated Fee is now ON TOP, not deducted. Use amount directly as recipient amount.
 * Kept for backwards compatibility only.
 */
export function calculateNetAmount(amount: number, coin: CoinType): number {
  return amount; // ✅ Recipient gets full amount, fee is ON TOP
}

/**
 * Get governance wallet address for a coin
 *
 * @param coin - BTC or ITC
 * @returns Governance wallet address
 */
export function getGovernanceAddress(coin: CoinType): string {
  return coin === "BTC" ? BTC_GOVERNANCE_ADDRESS : ITC_GOVERNANCE_ADDRESS;
}

/**
 * Calculate complete fee breakdown for a transaction
 *
 * @param amount - Amount user wants to send
 * @param coin - BTC or ITC
 * @param isPremium - Whether user has premium subscription
 * @returns Complete fee calculation breakdown
 *
 * @example
 * // Non-premium user sending 1 BTC
 * calculateFeeBreakdown(1.0, 'BTC', false)
 * // Returns: {
 * //   originalAmount: 1.0,
 * //   netAmount: 0.985,
 * //   feeAmount: 0.015,
 * //   feeRate: 0.015,
 * //   governanceAddress: 'bc1q...',
 * //   coin: 'BTC',
 * //   isPremium: false
 * // }
 *
 * // Premium user sending 1 BTC (no fees!)
 * calculateFeeBreakdown(1.0, 'BTC', true)
 * // Returns: {
 * //   originalAmount: 1.0,
 * //   netAmount: 1.0,
 * //   feeAmount: 0,
 * //   feeRate: 0,
 * //   governanceAddress: 'bc1q...',
 * //   coin: 'BTC',
 * //   isPremium: true
 * // }
 */
export function calculateFeeBreakdown(
  amount: number,
  coin: CoinType,
  isPremium: boolean = false,
): FeeCalculation {
  if (isPremium) {
    // Premium users pay zero fees
    return {
      originalAmount: amount,
      recipientAmount: amount,
      netAmount: amount, // deprecated field
      feeAmount: 0,
      totalCost: amount, // No fee, just the amount
      feeRate: 0,
      governanceAddress: getGovernanceAddress(coin),
      coin,
      isPremium: true,
    };
  }

  // ✅ NEW LOGIC: Fee is ON TOP of amount, not deducted FROM amount
  // User enters amount → Recipient gets FULL amount → Fee added on top
  const feeAmount = calculateFee(amount, coin);
  const recipientAmount = amount; // ✅ Recipient gets full amount
  const totalCost = amount + feeAmount; // ✅ Total deducted from wallet

  return {
    originalAmount: amount,
    recipientAmount,
    netAmount: amount, // deprecated - kept for backwards compatibility
    feeAmount,
    totalCost,
    feeRate: FEE_RATES[coin],
    governanceAddress: getGovernanceAddress(coin),
    coin,
    isPremium: false,
  };
}

/**
 * Format fee percentage for display
 *
 * @param coin - BTC or ITC
 * @returns Formatted percentage string
 *
 * @example
 * formatFeeRate('BTC') // Returns "1.5%"
 * formatFeeRate('ITC') // Returns "5.25%"
 */
export function formatFeeRate(coin: CoinType): string {
  const rate = FEE_RATES[coin];
  return `${(rate * 100).toFixed(2)}%`;
}

/**
 * Calculate savings from premium subscription
 * Based on average transaction volume
 *
 * @param monthlyTransactionVolume - Total $ volume sent per month
 * @param coin - BTC or ITC
 * @param subscriptionCost - Monthly or annual cost (default: $0.99/month)
 * @returns Monthly savings amount
 *
 * @example
 * // User sends $1000 BTC per month, pays $0.99 for premium
 * calculatePremiumSavings(1000, 'BTC', 0.99)
 * // Returns: 14.01 (saves $15 in fees - $0.99 subscription)
 *
 * // User sends $200 ITC per month
 * calculatePremiumSavings(200, 'ITC', 0.99)
 * // Returns: 9.51 (saves $10.50 in fees - $0.99 subscription)
 */
export function calculatePremiumSavings(
  monthlyTransactionVolume: number,
  coin: CoinType,
  subscriptionCost: number = 0.99,
): number {
  const feesWithoutPremium = calculateFee(monthlyTransactionVolume, coin);
  const savings = feesWithoutPremium - subscriptionCost;
  return Math.max(0, savings); // Never negative
}

/**
 * Calculate break-even point for premium subscription
 * Returns the monthly transaction volume needed to break even
 *
 * @param coin - BTC or ITC
 * @param subscriptionCost - Monthly cost (default: $0.99)
 * @returns Break-even volume
 *
 * @example
 * calculateBreakEven('BTC', 0.99) // Returns 66 ($66 * 1.5% = $0.99)
 * calculateBreakEven('ITC', 0.99) // Returns 18.86 ($18.86 * 5.25% = $0.99)
 */
export function calculateBreakEven(
  coin: CoinType,
  subscriptionCost: number = 0.99,
): number {
  const rate = FEE_RATES[coin];
  return subscriptionCost / rate;
}

/**
 * Validate transaction amount is above dust threshold
 * Prevents spam transactions with negligible fees
 *
 * @param amount - Amount in coin's base unit
 * @param coin - BTC or ITC
 * @returns True if amount is valid
 */
export function isValidTransactionAmount(
  amount: number,
  coin: CoinType,
): boolean {
  // Minimum amounts to prevent dust attacks
  const MIN_BTC = 0.00001; // ~$0.50 at $50k BTC
  const MIN_ITC = 0.01; // Adjust based on ITC price

  if (coin === "BTC") {
    return amount >= MIN_BTC;
  } else {
    return amount >= MIN_ITC;
  }
}

/**
 * Check if fee would be too small to process
 * Some blockchain networks reject very small outputs
 *
 * @param amount - Transaction amount
 * @param coin - BTC or ITC
 * @returns True if fee is processable
 */
export function isFeeProcessable(amount: number, coin: CoinType): boolean {
  const fee = calculateFee(amount, coin);

  // Minimum fee thresholds (satoshis/smallest unit)
  const MIN_BTC_FEE = 0.00000546; // 546 satoshis (dust limit)
  const MIN_ITC_FEE = 0.00001;

  if (coin === "BTC") {
    return fee >= MIN_BTC_FEE;
  } else {
    return fee >= MIN_ITC_FEE;
  }
}
