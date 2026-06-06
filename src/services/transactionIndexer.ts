// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Transaction Indexer Service - Mini Indexer for Accurate Transaction Classification
 *
 * Strategy:
 * 1. Track all wallet addresses (receive + change)
 * 2. Decode raw transactions to analyze inputs/outputs
 * 3. Fetch previous transactions to determine input ownership
 * 4. Classify: fromUs==false && toUs>0 = RECEIVED, fromUs==true = SENT
 * 5. Cache enriched data in localStorage for instant future loads
 */

import type { Transaction } from "../types/wallet";
import { WalletStorageService } from "../utils/walletStorage";
import { ElectrumConnectionManager } from "./directElectrumClient";
import * as bitcoin from "bitcoinjs-lib";
import * as interchained from "interchainedjs-lib";
import { BTCCrypto } from "./crypto/btc";
import { ITCCrypto } from "./crypto/itc";
import { NotificationService } from "./notificationService";

// ================================================================
// Types
// ================================================================

export interface IndexedTransaction {
  txid: string;
  type: "sent" | "received" | "self";
  amount: number; // In BTC/ITC (sent amount or received amount)
  fee: number; // Calculated fee for sent transactions
  timestamp: number;
  height: number;
  confirmations: number;
  status: "pending" | "confirmed";

  // Additional metadata
  recipient?: string; // For sent transactions
  sender?: string; // For received transactions
  change?: number; // Change amount for sent transactions

  // Indexing metadata
  indexed_at: number;
}

export interface TransactionIndex {
  walletId: string;
  coin: "BTC" | "ITC";
  address: string; // Primary address
  allAddresses: string[]; // All derived addresses (receive + change)
  transactions: IndexedTransaction[];
  lastSyncedHeight: number;
  lastSyncedAt: number;
  version: number;
}

// 🔥 Bump index version so old/bad data is cleared automatically
const INDEX_VERSION = 9; // v9: Patched analyzeTransaction - kills phantom received outputs, proper change handling, fixes multi-output payouts

const RECEIVE_ADDRESS_GAP = 20; // Blue Wallet standard: 20 receive addresses
const CHANGE_ADDRESS_GAP = 20; // Blue Wallet standard: 20 change addresses

// ================================================================
// TransactionIndexer Service
// ================================================================

export class TransactionIndexer {
  /**
   * Get storage key for transaction index
   */
  private static getIndexKey(walletId: string, coin: "BTC" | "ITC"): string {
    return `elara_tx_index_${walletId}_${coin}`;
  }

  /**
   * Load existing index from localStorage
   */
  static async loadIndex(
    walletId: string,
    coin: "BTC" | "ITC",
  ): Promise<TransactionIndex | null> {
    try {
      const key = this.getIndexKey(walletId, coin);
      const data = localStorage.getItem(key);

      if (!data) return null;

      const index: TransactionIndex = JSON.parse(data);

      // Check version compatibility
      if (index.version !== INDEX_VERSION) {
        console.log(
          `🔄 Index version mismatch (v${index.version} → v${INDEX_VERSION}) - One-time migration starting...`,
        );
        // Clear old index immediately to prevent rebuild loops
        localStorage.removeItem(key);
        console.log(`🗑️ Cleared old v${index.version} index, will rebuild as v${INDEX_VERSION}`);
        return null;
      }

      return index;
    } catch (error) {
      console.error("Failed to load transaction index:", error);
      return null;
    }
  }

  /**
   * Save index to localStorage
   */
  static async saveIndex(index: TransactionIndex): Promise<void> {
    try {
      const key = this.getIndexKey(index.walletId, index.coin);
      localStorage.setItem(key, JSON.stringify(index));
      console.log(
        `💾 Saved transaction index for ${index.coin} (${index.transactions.length} transactions)`,
      );
    } catch (error) {
      console.error("Failed to save transaction index:", error);
      throw error;
    }
  }

  /**
   * Clear index (for wallet deletion or reset)
   */
  static async clearIndex(
    walletId: string,
    coin?: "BTC" | "ITC",
  ): Promise<void> {
    if (coin) {
      localStorage.removeItem(this.getIndexKey(walletId, coin));
    } else {
      localStorage.removeItem(this.getIndexKey(walletId, "BTC"));
      localStorage.removeItem(this.getIndexKey(walletId, "ITC"));
    }
  }

  /**
   * Initialize new index structure
   */
  static async initializeIndex(
    walletId: string,
    coin: "BTC" | "ITC",
    primaryAddress: string,
    allAddresses: string[],
  ): Promise<TransactionIndex> {
    return {
      walletId,
      coin,
      address: primaryAddress,
      allAddresses,
      transactions: [],
      lastSyncedHeight: 0,
      lastSyncedAt: 0,
      version: INDEX_VERSION,
    };
  }

  /**
   * Derive all wallet addresses (receive + change) for indexing
   * NOTE: This is mnemonic-based. For WIF-only wallets we fall back to primary address only.
   */
  static async deriveAllAddresses(
    mnemonic: string,
    coin: "BTC" | "ITC",
    customBasePath?: string,
  ): Promise<string[]> {
    const addresses: string[] = [];

    // Derive receive addresses (0 to RECEIVE_ADDRESS_GAP-1)
    for (let i = 0; i < RECEIVE_ADDRESS_GAP; i++) {
      try {
        if (coin === "BTC") {
          const wallet = BTCCrypto.walletFromMnemonic(mnemonic, i, customBasePath);
          addresses.push(wallet.address);
        } else {
          const wallet = ITCCrypto.walletFromMnemonic(
            mnemonic,
            i,
            customBasePath,
          );
          addresses.push(wallet.address);
        }
      } catch (error) {
        console.warn(`Failed to derive ${coin} receive address ${i}:`, error);
      }
    }

    // Derive change addresses (0 to CHANGE_ADDRESS_GAP-1)
    for (let i = 0; i < CHANGE_ADDRESS_GAP; i++) {
      try {
        if (coin === "BTC") {
          const changeAddr = BTCCrypto.deriveChangeAddress(mnemonic, i, customBasePath);
          addresses.push(changeAddr.address);
        } else {
          const changeAddr = ITCCrypto.deriveChangeAddress(mnemonic, i, customBasePath);
          addresses.push(changeAddr.address);
        }
      } catch (error) {
        console.warn(`Failed to derive ${coin} change address ${i}:`, error);
      }
    }

    console.log(
      `📍 Derived ${addresses.length} ${coin} addresses for indexing (mnemonic mode)`,
    );
    return addresses;
  }

  /**
   * Get indexed transactions (load from cache)
   */
  static async getIndexedTransactions(
    coin: "BTC" | "ITC",
  ): Promise<IndexedTransaction[]> {
    const wallet = await WalletStorageService.getActiveWallet();
    if (!wallet) return [];

    const index = await this.loadIndex(wallet.id, coin);
    if (!index) return [];

    return index.transactions;
  }

  /**
   * Check if index needs syncing (new transactions or stale)
   */
  static async needsSync(coin: "BTC" | "ITC"): Promise<boolean> {
    const wallet = await WalletStorageService.getActiveWallet();
    if (!wallet) return false;

    const index = await this.loadIndex(wallet.id, coin);

    // No index exists
    if (!index) return true;

    // Stale (older than 5 minutes)
    const STALE_THRESHOLD = 5 * 60 * 1000;
    if (Date.now() - index.lastSyncedAt > STALE_THRESHOLD) {
      return true;
    }

    return false;
  }

  // ================================================================
  // Core Transaction Analysis (GPT's Algorithm)
  // ================================================================

  /**
   * Unified transaction fetch helper (handles Electrum server variations)
   */
  private static async fetchTxDetails(
    client: any,
    txid: string,
  ): Promise<{ hex: string; blocktime: number | null; confirmations: number }> {
    try {
      // Try JSON format first (verbose=true)
      const json = await client.getTransaction(txid, true);
      if (json && typeof json === "object" && json.hex) {
        return {
          hex: json.hex,
          blocktime: json.blocktime ?? null,
          confirmations: json.confirmations ?? 0,
        };
      }
    } catch (e) {
      // JSON fetch failed, fall back to hex
    }

    // Fallback to raw hex (verbose=false)
    const hex = await client.getTransaction(txid, false);
    return {
      hex,
      blocktime: null,
      confirmations: 0,
    };
  }

  /**
   * Analyze a transaction to classify it as SENT, RECEIVED, or SELF
   * (Patched v9 — no phantom outputs, proper change handling)
   */
  static async analyzeTransaction(
    txHash: string,
    height: number,
    allOurAddresses: string[],
    coin: "BTC" | "ITC",
    client: any,
    prevCache: Record<
      string,
      { hex: string; blocktime: number | null; confirmations: number }
    >,
    prefetchedTxDetails?: { hex: string; blocktime: number | null; confirmations: number }
  ): Promise<IndexedTransaction | null> {
    console.log(`🔍 Analyzing transaction: ${txHash.substring(0, 16)}...`);

    // Use pre-fetched details if available, otherwise fetch now
    const txDetails = prefetchedTxDetails || await this.fetchTxDetails(client, txHash);

    // Decode tx
    const tx =
      coin === "BTC"
        ? bitcoin.Transaction.fromHex(txDetails.hex)
        : interchained.Transaction.fromHex(txDetails.hex);

    // OUTPUT ANALYSIS
    let toUs = 0;
    let toOthers = 0;
    let firstExternalRecipient: string | undefined;

    for (const out of tx.outs) {
      const script = Buffer.from(out.script);
      let outAddr: string;

      try {
        outAddr =
          coin === "BTC"
            ? bitcoin.address.fromOutputScript(script, bitcoin.networks.bitcoin)
            : interchained.address.fromOutputScript(
                script,
                interchained.networks.bitcoin
              );
      } catch (e) {
        continue; // Non-standard script, ignore
      }

      const value = Number(out.value) / 1e8;

      if (allOurAddresses.includes(outAddr)) {
        toUs += value;
      } else {
        toOthers += value;
        if (!firstExternalRecipient) firstExternalRecipient = outAddr;
      }
    }

    // INPUT OWNERSHIP ANALYSIS
    let fromUs = false;
    let totalInputValue = 0;
    let failed = 0;

    for (const input of tx.ins) {
      const prevTxId = Buffer.from(input.hash).reverse().toString("hex");

      try {
        if (!prevCache[prevTxId]) {
          prevCache[prevTxId] = await this.fetchTxDetails(client, prevTxId);
        }

        const prevTxRaw = prevCache[prevTxId].hex;

        const prevTx =
          coin === "BTC"
            ? bitcoin.Transaction.fromHex(prevTxRaw)
            : interchained.Transaction.fromHex(prevTxRaw);

        const prevOut = prevTx.outs[input.index];
        const prevScript = Buffer.from(prevOut.script);

        let prevAddr: string;

        try {
          prevAddr =
            coin === "BTC"
              ? bitcoin.address.fromOutputScript(
                  prevScript,
                  bitcoin.networks.bitcoin
                )
              : interchained.address.fromOutputScript(
                  prevScript,
                  interchained.networks.bitcoin
                );
        } catch (e) {
          continue;
        }

        const prevValue = Number(prevOut.value) / 1e8;
        totalInputValue += prevValue;

        if (allOurAddresses.includes(prevAddr)) fromUs = true;
      } catch (e) {
        failed++;
      }
    }

    // If we failed to fetch every input — skip (prevents phantom txs)
    if (failed === tx.ins.length) {
      console.warn(`⚠️ Skip tx ${txHash} — failed inputs`);
      return null;
    }

    // IRRELEVANT TX
    if (!fromUs && toUs === 0) return null;

    // CLASSIFICATION (PATCHED 🚀)

    /**
     * RULE 1 — If ANY input belongs to us → NOT RECEIVED.
     * Only SENT or SELF.
     */
    if (fromUs) {
      if (toOthers === 0) {
        // All outputs go back to us = SELF
        return {
          txid: txHash,
          type: "self",
          amount: 0,
          fee: 0,
          timestamp: txDetails.blocktime
            ? txDetails.blocktime * 1000
            : Date.now(),
          height,
          confirmations: txDetails.confirmations,
          status: height > 0 ? "confirmed" : "pending",
          indexed_at: Date.now()
        };
      }

      // SENT (with change merged)
      const fee = totalInputValue - toUs - toOthers;

      return {
        txid: txHash,
        type: "sent",
        amount: toOthers, // ONLY external amount
        fee,
        change: toUs,
        recipient: firstExternalRecipient,
        timestamp: txDetails.blocktime
          ? txDetails.blocktime * 1000
          : Date.now(),
        height,
        confirmations: txDetails.confirmations,
        status: height > 0 ? "confirmed" : "pending",
        indexed_at: Date.now()
      };
    }

    /**
     * RULE 2 — If NONE of the inputs are ours AND we received any → RECEIVED
     */
    if (!fromUs && toUs > 0) {
      return {
        txid: txHash,
        type: "received",
        amount: toUs,
        fee: 0,
        sender: undefined,
        timestamp: txDetails.blocktime
          ? txDetails.blocktime * 1000
          : Date.now(),
        height,
        confirmations: txDetails.confirmations,
        status: height > 0 ? "confirmed" : "pending",
        indexed_at: Date.now()
      };
    }

    // Should never reach here
    return null;
  }

  // ================================================================
  // Background Sync (Progressive Indexing)
  // ================================================================

  /**
   * 👁️ WATCH-ONLY: Simplified transaction analyzer (outputs only, no input ownership)
   * Watch-only wallets can ONLY detect RECEIVED transactions
   * SENT transactions are impossible to detect without private keys
   */
  static async analyzeWatchOnlyTx(
    txHash: string,
    height: number,
    primaryAddress: string,
    coin: "BTC" | "ITC",
    client: any
  ): Promise<IndexedTransaction | null> {
    const txDetails = await this.fetchTxDetails(client, txHash);
    const tx =
      coin === "BTC"
        ? bitcoin.Transaction.fromHex(txDetails.hex)
        : interchained.Transaction.fromHex(txDetails.hex);

    // Only check OUTPUTS (never inputs - we have no private key)
    let receivedAmount = 0;

    for (const out of tx.outs) {
      try {
        const script = Buffer.from(out.script);
        const outAddr =
          coin === "BTC"
            ? bitcoin.address.fromOutputScript(script, bitcoin.networks.bitcoin)
            : interchained.address.fromOutputScript(
                script,
                interchained.networks.bitcoin
              );
        if (outAddr === primaryAddress) {
          receivedAmount += Number(out.value) / 1e8;
        }
      } catch (_) {
        continue; // Non-standard script, skip
      }
    }

    // No outputs to us → irrelevant
    if (receivedAmount === 0) return null;

    return {
      txid: txHash,
      type: "received",
      amount: receivedAmount,
      fee: 0,
      sender: undefined,
      timestamp: txDetails.blocktime
        ? txDetails.blocktime * 1000
        : Date.now(),
      height,
      confirmations: txDetails.confirmations,
      status: height > 0 ? "confirmed" : "pending",
      indexed_at: Date.now()
    };
  }

  /**
   * 👁️ WATCH-ONLY: Dedicated indexer for watch-only wallets (single address only)
   */
  static async syncWatchOnlyTransactions(
    coin: "BTC" | "ITC",
    onProgress?: (
      current: number,
      total: number,
      tx: IndexedTransaction,
    ) => void,
  ): Promise<IndexedTransaction[]> {
    const wallet = await WalletStorageService.getActiveWallet();
    if (!wallet) {
      throw new Error("No active wallet");
    }

    if (!wallet.watchOnly) {
      throw new Error("This method is only for watch-only wallets");
    }

    console.log(`👁️ [WATCH-ONLY] Starting transaction sync for ${coin}...`);

    const coinData = coin === "BTC" ? wallet.btc : wallet.itc;
    const primaryAddress = coinData?.address;

    if (!primaryAddress) {
      throw new Error(`Missing primary address for ${coin}`);
    }

    // Watch-only wallets: ONLY the primary address (no HD derivation)
    const allAddresses = [primaryAddress];
    console.log(`👁️ [WATCH-ONLY] Syncing single address: ${primaryAddress}`);

    // Load or initialize index
    let index = await this.loadIndex(wallet.id, coin);
    if (!index) {
      index = await this.initializeIndex(
        wallet.id,
        coin,
        primaryAddress,
        allAddresses,
      );
    } else {
      index.address = primaryAddress;
      index.allAddresses = allAddresses;
    }

    // Connect to ElectrumX
    const manager = ElectrumConnectionManager.getInstance();
    const client = await manager.getClient(coin);

    // Fetch transaction history for the single address
    console.log(`🔍 [WATCH-ONLY] Fetching history for ${primaryAddress}...`);

    let history: { tx_hash: string; height: number }[] = [];
    try {
      const h = await client.getHistory(primaryAddress);
      history = h || [];
      console.log(`✓ [WATCH-ONLY] Found ${history.length} transactions`);
    } catch (error) {
      console.error(`❌ [WATCH-ONLY] Failed to fetch history:`, error);
      throw new Error(`Failed to fetch transaction history for ${coin}`);
    }

    // Remove stale transactions (reorgs/replacements)
    const currentTxIds = new Set(history.map((h) => h.tx_hash));
    const staleTxs = index.transactions.filter(
      (tx) => !currentTxIds.has(tx.txid),
    );
    if (staleTxs.length > 0) {
      console.log(
        `🗑️ [WATCH-ONLY] Removing ${staleTxs.length} stale transactions`,
      );
      index.transactions = index.transactions.filter((tx) =>
        currentTxIds.has(tx.txid),
      );
      await this.saveIndex(index);
    }

    // Check pending transactions for confirmations
    const watchHistoryHeightMap = new Map(history.map(h => [h.tx_hash, h.height]));
    for (const tx of index.transactions) {
      if (tx.status === 'pending') {
        const newHeight = watchHistoryHeightMap.get(tx.txid);
        if (newHeight && newHeight > 0) {
          tx.status = 'confirmed';
          tx.height = newHeight;
          tx.confirmations = 1;
          if (tx.type === 'sent' || tx.type === 'received') {
            NotificationService.notifyTransactionConfirmed(coin, tx.amount, tx.type);
          }
          console.log(`🔔 [WATCH-ONLY] ${coin} ${tx.type} tx confirmed: ${tx.txid.substring(0, 16)}...`);
        }
      }
    }

    // Filter to only new transactions (incremental sync)
    const existingTxIds = new Set(index.transactions.map((tx) => tx.txid));
    const newHistory = history.filter(
      (item) => !existingTxIds.has(item.tx_hash),
    );

    console.log(
      `🔄 [WATCH-ONLY] ${newHistory.length} new transactions to index`,
    );

    const newTransactions: IndexedTransaction[] = [];

    for (let i = 0; i < newHistory.length; i++) {
      const item = newHistory[i];

      try {
        // 👁️ Use simplified watch-only analyzer (no input ownership, outputs only)
        const indexedTx = await this.analyzeWatchOnlyTx(
          item.tx_hash,
          item.height,
          primaryAddress,
          coin,
          client,
        );

        if (!indexedTx) {
          console.log(
            `⏭️ [WATCH-ONLY] Skipped irrelevant tx ${i + 1}/${newHistory.length}`,
          );
          continue;
        }

        newTransactions.push(indexedTx);
        index.transactions.push(indexedTx);

        if (indexedTx.type === 'received') {
          NotificationService.notifyTransactionReceived(coin, indexedTx.amount);
        }

        if (onProgress) {
          onProgress(i + 1, newHistory.length, indexedTx);
        }

        console.log(
          `✅ [WATCH-ONLY] Indexed ${coin} ${indexedTx.type}: ${indexedTx.amount} (${i + 1}/${newHistory.length})`,
        );
      } catch (error) {
        console.error(
          `❌ [WATCH-ONLY] Failed to analyze tx ${item.tx_hash}:`,
          error,
        );
      }
    }

    // Update index metadata
    index.lastSyncedAt = Date.now();
    index.lastSyncedHeight =
      history.length > 0 ? Math.max(...history.map((h) => h.height)) : 0;

    // Sort by timestamp (newest first)
    index.transactions.sort((a, b) => b.timestamp - a.timestamp);

    // Save index
    await this.saveIndex(index);

    // Fire terminal progress callback
    if (onProgress) {
      onProgress(newHistory.length, newHistory.length, {
        txid: "",
        type: "self",
        amount: 0,
        fee: 0,
        timestamp: Date.now(),
        height: 0,
        confirmations: 0,
        status: "confirmed",
        indexed_at: Date.now(),
      });
    }

    console.log(
      `✅ [WATCH-ONLY] Sync complete: ${newTransactions.length} new transactions indexed`,
    );
    return index.transactions;
  }

  /**
   * Sync transactions for HD/WIF wallets (requires PIN for HD mode)
   * Returns progress updates via callback
   * @param coin - BTC or ITC
   * @param onProgress - Callback for progress updates
   * @param pin - User PIN for decrypting mnemonic (required for HD wallet scanning)
   */
  static async syncTransactions(
    coin: "BTC" | "ITC",
    onProgress?: (
      current: number,
      total: number,
      tx: IndexedTransaction,
    ) => void,
    pin?: string,
  ): Promise<IndexedTransaction[]> {
    const wallet = await WalletStorageService.getActiveWallet();
    if (!wallet) {
      throw new Error("No active wallet");
    }

    // 👁️ WATCH-ONLY: Use dedicated indexer (no PIN required)
    if (wallet.watchOnly) {
      console.log(`👁️ Redirecting to watch-only indexer...`);
      return this.syncWatchOnlyTransactions(coin, onProgress);
    }

    console.log(`🔄 Starting transaction sync for ${coin}...`);

    const coinData = coin === "BTC" ? wallet.btc : wallet.itc;
    const primaryAddress = coinData?.address;

    if (!primaryAddress) {
      throw new Error(`Missing primary address for ${coin}`);
    }

    // Try to get mnemonic (HD wallet mode). If missing, fall back to single-address mode (WIF).
    let mnemonic: string | null = null;
    let allAddresses: string[] = [];

    // Try to decrypt mnemonic if available (requires PIN)
    if (wallet.encryptedMnemonic && pin) {
      try {
        mnemonic = await WalletStorageService.decryptWalletMnemonic(
          wallet.id,
          pin,
        );
        console.log(`🔓 Mnemonic decrypted for HD wallet scanning`);
      } catch (error) {
        console.error(`❌ Failed to decrypt mnemonic:`, error);
        throw new Error(
          "Failed to decrypt wallet. Please check your PIN and try again.",
        );
      }
    } else if (wallet.encryptedMnemonic && !pin) {
      throw new Error(
        "PIN required for HD wallet scanning. Wallet uses multiple addresses (receive + change).",
      );
    }

    if (mnemonic) {
      const customPath = coinData?.derivationPath;
      allAddresses = await this.deriveAllAddresses(mnemonic, coin, customPath);
      // Ensure primary address is included
      if (!allAddresses.includes(primaryAddress)) {
        allAddresses.unshift(primaryAddress);
      }
      console.log(
        `🔑 Using HD mode for ${coin}: ${allAddresses.length} derived addresses`,
      );
    } else {
      console.log(
        `🔑 Using single-address mode for ${coin}: ${primaryAddress}`,
      );
      allAddresses = [primaryAddress];
    }

    // Load or initialize index
    let index = await this.loadIndex(wallet.id, coin);
    if (!index) {
      index = await this.initializeIndex(
        wallet.id,
        coin,
        primaryAddress,
        allAddresses,
      );
    } else {
      index.address = primaryAddress;
      index.allAddresses = allAddresses;
    }

    // Connect to ElectrumX
    const manager = ElectrumConnectionManager.getInstance();
    const client = await manager.getClient(coin);

    // Fetch transaction history for ALL addresses
    console.log(
      `🔍 Fetching history for ${allAddresses.length} addresses (batched)...`,
    );

    const histories = await Promise.all(
      allAddresses.map(async (addr) => {
        try {
          const h = await client.getHistory(addr);
          if (h && h.length > 0) {
            console.log(
              `  ✓ ${addr.substring(0, 10)}... has ${h.length} transactions`,
            );
          }
          return h || [];
        } catch (error) {
          console.warn(`  ⚠️ Failed to fetch history for ${addr}:`, error);
          return [];
        }
      }),
    );

    const fullHistory = histories.flat();

    // Deduplicate transactions by txid (keep last occurrence)
    const historyMap = new Map<string, { tx_hash: string; height: number }>();
    for (const h of fullHistory) {
      // If seen before, keep the entry with greater height
      const existing = historyMap.get(h.tx_hash);
      if (!existing || h.height > existing.height) {
        historyMap.set(h.tx_hash, h);
      }
    }
    const history = Array.from(historyMap.values());

    console.log(
      `📜 Found ${history.length} unique transactions across ${allAddresses.length} addresses for ${coin}`,
    );

    // Remove stale transactions (reorgs/replacements)
    const currentTxIds = new Set(history.map((h) => h.tx_hash));
    const staleTxs = index.transactions.filter(
      (tx) => !currentTxIds.has(tx.txid),
    );
    if (staleTxs.length > 0) {
      console.log(
        `🗑️  Removing ${staleTxs.length} stale transactions (reorg/replacement)`,
      );
      index.transactions = index.transactions.filter((tx) =>
        currentTxIds.has(tx.txid),
      );
      await this.saveIndex(index);
      console.log(
        `💾 Persisted reconciliation (removed ${staleTxs.length} stale txs)`,
      );
    }

    // Check pending transactions for confirmations
    const historyHeightMap = new Map(history.map(h => [h.tx_hash, h.height]));
    for (const tx of index.transactions) {
      if (tx.status === 'pending') {
        const newHeight = historyHeightMap.get(tx.txid);
        if (newHeight && newHeight > 0) {
          tx.status = 'confirmed';
          tx.height = newHeight;
          tx.confirmations = 1;
          if (tx.type === 'sent' || tx.type === 'received') {
            NotificationService.notifyTransactionConfirmed(coin, tx.amount, tx.type);
          }
          console.log(`🔔 ${coin} ${tx.type} tx confirmed: ${tx.txid.substring(0, 16)}...`);
        }
      }
    }

    // Filter to only new transactions (incremental sync)
    const existingTxIds = new Set(index.transactions.map((tx) => tx.txid));
    const newHistory = history.filter(
      (item) => !existingTxIds.has(item.tx_hash),
    );

    console.log(
      `🔄 ${newHistory.length} new transactions to index (${history.length - newHistory.length} already indexed)`,
    );

    // 🚀 OPTIMIZED: Rate-limited batch fetching (respects ElectrumX server limits)
    console.log(`⚡ Batch-fetching ${newHistory.length} transactions (batches of 3 with 1s delay)...`);
    const fetchStart = Date.now();
    
    const txDetailsMap = new Map<string, { hex: string; blocktime: number | null; confirmations: number }>();
    const BATCH_SIZE = 3; // Very small batches to avoid "excessive resource usage" errors
    const BATCH_DELAY_MS = 1000; // Wait 1 second between batches to respect rate limits
    
    // Process in small batches with delays
    for (let i = 0; i < newHistory.length; i += BATCH_SIZE) {
      const batch = newHistory.slice(i, i + BATCH_SIZE);
      const batchNum = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(newHistory.length / BATCH_SIZE);
      
      console.log(`📦 Fetching batch ${batchNum}/${totalBatches} (${batch.length} transactions)...`);
      
      // Fetch this batch in parallel
      await Promise.all(
        batch.map(async (item) => {
          try {
            const details = await this.fetchTxDetails(client, item.tx_hash);
            txDetailsMap.set(item.tx_hash, details);
          } catch (error) {
            console.error(`Failed to fetch tx ${item.tx_hash}:`, error);
          }
        })
      );
      
      console.log(`✅ Batch ${batchNum}/${totalBatches} complete (${txDetailsMap.size}/${newHistory.length} total)`);
      
      // Wait between batches to avoid rate limiting (except for last batch)
      if (i + BATCH_SIZE < newHistory.length) {
        await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
      }
    }
    
    const fetchDuration = ((Date.now() - fetchStart) / 1000).toFixed(1);
    console.log(`✅ All batches fetched: ${txDetailsMap.size}/${newHistory.length} transactions in ${fetchDuration}s`);

    // Global prevCache for speed
    const prevCache: Record<
      string,
      { hex: string; blocktime: number | null; confirmations: number }
    > = {};

    const newTransactions: IndexedTransaction[] = [];

    // Now analyze transactions sequentially (analysis requires prevCache state)
    for (let i = 0; i < newHistory.length; i++) {
      const item = newHistory[i];

      try {
        // Get pre-fetched transaction details
        const prefetchedData = txDetailsMap.get(item.tx_hash);
        
        const indexedTx = await this.analyzeTransaction(
          item.tx_hash,
          item.height,
          allAddresses,
          coin,
          client,
          prevCache,
          prefetchedData, // Pass pre-fetched data to avoid redundant network calls
        );

        if (!indexedTx) {
          console.log(
            `⏭️  Skipped irrelevant tx ${i + 1}/${newHistory.length}`,
          );
          continue;
        }

        newTransactions.push(indexedTx);
        index.transactions.push(indexedTx);

        if (indexedTx.type === 'received') {
          NotificationService.notifyTransactionReceived(coin, indexedTx.amount);
        }

        if (onProgress) {
          onProgress(i + 1, newHistory.length, indexedTx);
        }

        console.log(
          `✅ Indexed ${coin} ${indexedTx.type}: ${indexedTx.amount} (${i + 1}/${newHistory.length})`,
        );
        
        // 💾 Save progress every 10 transactions (smart caching)
        if (newTransactions.length % 10 === 0) {
          await this.saveIndex(index);
          console.log(`💾 Progress saved: ${newTransactions.length}/${newHistory.length} indexed`);
        }
      } catch (error) {
        console.error(`Failed to analyze transaction ${item.tx_hash}:`, error);
      }
    }

    // Update index metadata
    index.lastSyncedAt = Date.now();
    index.lastSyncedHeight =
      history.length > 0 ? Math.max(...history.map((h) => h.height)) : 0;

    // Sort by timestamp (newest first)
    index.transactions.sort((a, b) => b.timestamp - a.timestamp);

    // Save index (final state with new transactions)
    await this.saveIndex(index);

    // Always fire terminal progress callback with safe dummy tx
    if (onProgress) {
      onProgress(newHistory.length, newHistory.length, {
        txid: "",
        type: "self",
        amount: 0,
        fee: 0,
        timestamp: Date.now(),
        height: 0,
        confirmations: 0,
        status: "confirmed",
        indexed_at: Date.now(),
      });
    }

    console.log(
      `✅ Sync complete: ${newTransactions.length} new transactions indexed, ${staleTxs.length} removed`,
    );
    return index.transactions;
  }

  /**
   * Quick refresh (check for new transactions only)
   * @param coin - BTC or ITC
   * @param pin - User PIN for decrypting mnemonic (required for HD wallet scanning)
   */
  static async quickRefresh(
    coin: "BTC" | "ITC",
    pin?: string,
  ): Promise<IndexedTransaction[]> {
    return this.syncTransactions(coin, undefined, pin);
  }
}
