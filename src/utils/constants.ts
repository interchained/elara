// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Elara Wallet - Governance & System Constants
 *
 * SECURITY NOTICE: These addresses are hardcoded and immutable.
 * All governance fees are sent to these publicly-visible addresses.
 */

// ============================================
// GOVERNANCE WALLET ADDRESSES
// ============================================

/**
 * Bitcoin Governance Wallet
 * Receives 1% of all non-premium BTC transactions
 */
export const BTC_GOVERNANCE_ADDRESS =
  "bc1q4v53t4l40mlcn2nyj03k7mzdplptgc2v8u4zus";

/**
 * Interchained Governance Wallet
 * Receives 1% of all non-premium ITC transactions
 */
export const ITC_GOVERNANCE_ADDRESS =
  "itc1q4v53t4l40mlcn2nyj03k7mzdplptgc2vckr23a";

/**
 * Consolidated governance wallets object for easy access
 */
export const GOVERNANCE_WALLETS = {
  BTC: BTC_GOVERNANCE_ADDRESS,
  ITC: ITC_GOVERNANCE_ADDRESS,
} as const;

// ============================================
// FEE STRUCTURE
// ============================================

/**
 * Transaction Fee Rates (Percentage-based)
 */
export const FEE_RATES = {
  BTC: 0.01, // 1%
  ITC: 0.01, // 1%
} as const;

/**
 * Premium Subscription Product IDs (Google Play)
 */
export const SUBSCRIPTION_PRODUCTS = {
  MONTHLY: "elara_premium_monthly", // $0.99/month
  ANNUAL: "elara_premium_annual", // $9.99/year
} as const;

/**
 * Premium Subscription Pricing
 */
export const SUBSCRIPTION_PRICING = {
  MONTHLY: 0.99,
  ANNUAL: 9.99,
  ANNUAL_MONTHLY_EQUIVALENT: 0.83, // $9.99 / 12 months
  ANNUAL_SAVINGS: 2.89, // (0.99 * 12) - 9.99
  ANNUAL_DISCOUNT_PERCENT: 17, // ((11.88 - 9.99) / 11.88) * 100
} as const;

// ============================================
// FEATURE FLAGS
// ============================================

/**
 * Enable/disable monetization features
 * Set to false for testing without fees
 */
export const MONETIZATION_ENABLED = true;

/**
 * Sandbox mode for testing subscriptions
 * Set to true when testing with Google Play sandbox
 */
export const SUBSCRIPTION_SANDBOX_MODE = false;

/**
 * Android Package Name
 * Used for deep linking and subscription management
 */
export const PACKAGE_NAME = "org.interchained.elara";
