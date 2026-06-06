// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Proactive Transaction Indexer Service
 * 
 * Triggers background transaction indexing as soon as PIN becomes available.
 * Ensures all wallet transactions are indexed before user navigates to Send/History screens.
 */

import { TransactionIndexer } from './transactionIndexer';
import { WalletStorageService } from '../utils/walletStorage';
import { sessionStore } from '../stores/sessionStore';

export class ProactiveIndexerService {
  private static syncInProgress = false;
  private static lastSyncTime = 0;
  private static MIN_SYNC_INTERVAL = 30000; // Don't sync more than once per 30 seconds

  /**
   * Trigger proactive sync for both BTC and ITC
   * Runs in background, doesn't block UI
   */
  static async triggerBackgroundSync(): Promise<void> {
    // Prevent duplicate syncs
    if (this.syncInProgress) {
      console.log('⏭️ Proactive sync already in progress, skipping...');
      return;
    }

    // Rate limiting - don't sync too frequently
    const now = Date.now();
    if (now - this.lastSyncTime < this.MIN_SYNC_INTERVAL) {
      console.log('⏭️ Proactive sync recently completed, skipping...');
      return;
    }

    const activeWallet = await WalletStorageService.getActiveWallet();
    if (!activeWallet) {
      console.log('⚠️ No active wallet - skipping proactive sync');
      return;
    }

    // 👁️ WATCH-ONLY: Sync without PIN
    if (activeWallet.watchOnly) {
      console.log('👁️ [PROACTIVE] Watch-only wallet - syncing without PIN');
      this.syncInProgress = true;
      this.lastSyncTime = now;

      Promise.all([
        this.syncCoin('BTC', undefined),
        this.syncCoin('ITC', undefined)
      ])
      .then(() => {
        console.log('✅ [PROACTIVE] Watch-only sync complete for both coins');
      })
      .catch((error) => {
        console.error('❌ [PROACTIVE] Watch-only sync failed:', error);
      })
      .finally(() => {
        this.syncInProgress = false;
      });
      return;
    }

    // HD/WIF WALLETS: Require PIN
    const pin = await sessionStore.getPin();
    if (!pin) {
      console.log('⚠️ No PIN available - skipping proactive sync for HD/WIF wallet');
      return;
    }

    this.syncInProgress = true;
    this.lastSyncTime = now;

    console.log('🚀 [PROACTIVE] Starting background transaction indexer sync...');

    // Run sync for both coins in background (non-blocking)
    Promise.all([
      this.syncCoin('BTC', pin),
      this.syncCoin('ITC', pin)
    ])
    .then(() => {
      console.log('✅ [PROACTIVE] Background sync complete for both coins');
    })
    .catch((error) => {
      console.error('❌ [PROACTIVE] Background sync failed:', error);
    })
    .finally(() => {
      this.syncInProgress = false;
    });
  }

  /**
   * Sync a single coin with progress tracking
   */
  private static async syncCoin(coin: 'BTC' | 'ITC', pin?: string): Promise<void> {
    try {
      const needsSync = await TransactionIndexer.needsSync(coin);
      
      if (!needsSync) {
        console.log(`✓ [PROACTIVE] ${coin} index is up-to-date`);
        return;
      }

      console.log(`🔄 [PROACTIVE] Syncing ${coin} transaction index...`);
      
      await TransactionIndexer.syncTransactions(
        coin,
        (current, total) => {
          // Optional: Could emit progress events here
          console.log(`  📊 [PROACTIVE] ${coin}: ${current}/${total} transactions indexed`);
        },
        pin
      );

      console.log(`✅ [PROACTIVE] ${coin} sync complete`);
    } catch (error) {
      console.error(`❌ [PROACTIVE] ${coin} sync failed:`, error);
      // Don't throw - allow other coin to continue
    }
  }

  /**
   * Force a fresh sync (ignores rate limiting)
   */
  static async forceSyncNow(): Promise<void> {
    this.lastSyncTime = 0;
    await this.triggerBackgroundSync();
  }
}
