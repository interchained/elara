// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Transaction History Service - Uses TransactionIndexer for accurate classification
 *
 * Strategy:
 * 1. Load indexed transactions instantly from cache (TransactionIndexer)
 * 2. Trigger background sync if needed (analyzes inputs/outputs for accuracy)
 * 3. Convert IndexedTransaction format to Transaction format (UI compatibility)
 * 4. Force refresh on send transaction or manual refresh
 */

import type { Transaction } from "../types/wallet";
import { WalletStorageService } from "../utils/walletStorage";
import {
  TransactionIndexer,
  type IndexedTransaction,
} from "./transactionIndexer";
import { sessionStore } from "../stores/sessionStore";

export class TransactionHistoryService {
  /**
   * Sync progress callback type
   */
  static onSyncProgress?: (
    coin: "BTC" | "ITC",
    current: number,
    total: number,
    tx?: IndexedTransaction,
  ) => void;

  /**
   * Get transaction history (uses TransactionIndexer with accurate classification)
   * ✅ Watch-only wallets: Skip PIN requirement, single-address query only
   */
  static async getHistory(
    address: string,
    coin: "BTC" | "ITC",
    forceRefresh: boolean = false,
  ): Promise<Transaction[]> {
    const activeWallet = await WalletStorageService.getActiveWallet();
    if (!activeWallet) return [];

    // Load from index (instant)
    let indexedTxs: IndexedTransaction[] =
      await TransactionIndexer.getIndexedTransactions(coin);

    // Instant cached load (no refresh)
    if (!forceRefresh && indexedTxs.length > 0) {
      console.log(
        `💾 Loaded ${indexedTxs.length} ${coin} transactions from index`,
      );

      // Trigger background sync if stale (skip for watch-only if no PIN)
      const needsSync = await TransactionIndexer.needsSync(coin);
      if (needsSync) {
        console.log(
          `🔄 Index stale — triggering background sync for ${coin}...`,
        );
        this.backgroundSync(coin);
      }

      return this.convertToTransactionFormat(indexedTxs, coin, address);
    }

    // Full sync now (forced or no cache)
    console.log(`🔍 Syncing ${coin} transaction index...`);

    // 👁️ WATCH-ONLY MODE: Use dedicated watch-only indexer (no PIN, no decryption)
    if (activeWallet.watchOnly) {
      console.log(`👁️ Watch-only wallet - using syncWatchOnlyTransactions (no PIN needed)`);
      indexedTxs = await TransactionIndexer.syncWatchOnlyTransactions(
        coin,
        (current, total, tx) => {
          if (this.onSyncProgress) {
            this.onSyncProgress(coin, current, total);
          }
        }
      );
      return this.convertToTransactionFormat(indexedTxs, coin, address);
    }

    // Get PIN from session (required for HD wallet scanning)
    const pin = await sessionStore.getPin();
    if (!pin) {
      console.error(
        "❌ PIN not available in session - cannot sync HD wallet transactions",
      );
      throw new Error(
        "Session locked. Please unlock wallet to sync transactions.",
      );
    }

    indexedTxs = await TransactionIndexer.syncTransactions(
      coin,
      (current, total, tx) => {
        if (this.onSyncProgress) {
          this.onSyncProgress(coin, current, total);
        }
      },
      pin, // Pass PIN for HD wallet scanning
    );

    return this.convertToTransactionFormat(indexedTxs, coin, address);
  }

  /**
   * Background sync (non-blocking)
   */
  private static async backgroundSync(coin: "BTC" | "ITC") {
    try {
      const activeWallet = await WalletStorageService.getActiveWallet();
      if (!activeWallet) return;

      // 👁️ WATCH-ONLY: Use dedicated watch-only indexer (no PIN needed)
      if (activeWallet.watchOnly) {
        console.log(`🔄 Background sync (watch-only, no PIN) for ${coin}`);
        await TransactionIndexer.syncWatchOnlyTransactions(coin);
        return;
      }

      // Get PIN from session (required for HD wallet scanning)
      const pin = await sessionStore.getPin();
      if (!pin) {
        console.warn(`⚠️ Background sync skipped for ${coin} - session locked`);
        return;
      }

      await TransactionIndexer.syncTransactions(coin, undefined, pin);
    } catch (error) {
      console.error(`Background sync failed for ${coin}:`, error);
    }
  }

  /**
   * Convert IndexedTransaction to Transaction format (UI compatibility)
   */
  private static convertToTransactionFormat(
    indexedTxs: IndexedTransaction[],
    coin: "BTC" | "ITC",
    address: string,
  ): Transaction[] {
    return indexedTxs.map((tx) => ({
      // ⚡ STABLE ID — no index appended
      id: `${coin.toLowerCase()}_${tx.txid}`,

      // ⚡ Keep `self` as `self` — UI decides the color/label
      type: tx.type,

      amount: tx.amount,
      asset: coin,
      address,
      timestamp: new Date(tx.timestamp),
      status: tx.status,
      fee: tx.fee,
      hash: tx.txid,
      confirmations: tx.confirmations,
    }));
  }

  /**
   * Clear cache for wallet (triggers re-sync on next load)
   */
  static async clearCache(coin?: "BTC" | "ITC") {
    const activeWallet = await WalletStorageService.getActiveWallet();
    if (!activeWallet) return;

    await TransactionIndexer.clearIndex(activeWallet.id, coin);
    console.log(`🗑️ Cleared transaction cache for ${coin || "ALL coins"}`);
  }

  /**
   * Get combined BTC + ITC history for active wallet
   */
  static async getAllHistory(
    forceRefresh: boolean = false,
  ): Promise<Transaction[]> {
    const activeWallet = await WalletStorageService.getActiveWallet();
    if (!activeWallet) return [];

    const [btcHistory, itcHistory] = await Promise.all([
      this.getHistory(activeWallet.btc.address, "BTC", forceRefresh),
      this.getHistory(activeWallet.itc.address, "ITC", forceRefresh),
    ]);

    // Combine and sort newest → oldest
    return [...btcHistory, ...itcHistory].sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime(),
    );
  }
}
