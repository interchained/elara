// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Balance Service - Fetches real wallet balances via TransactionIndexer
 * Uses indexed transaction data for accurate multi-address balance calculation
 * Includes ALL derived addresses (receive + change) for HD wallets
 */

import { WalletStorageService } from '../utils/walletStorage';
import { ElectrumConnectionManager } from './directElectrumClient';
import { TransactionIndexer } from './transactionIndexer';

export interface WalletBalance {
  btc: {
    confirmed: number; // satoshis
    unconfirmed: number; // satoshis
    total: number; // satoshis
    totalBTC: number; // BTC (8 decimals)
  };
  itc: {
    confirmed: number; // satoshis
    unconfirmed: number; // satoshis
    total: number; // satoshis
    totalITC: number; // ITC (8 decimals)
  };
}

export class BalanceService {
  /**
   * Fetch LIVE balance directly from blockchain (ElectrumX)
   * ✅ Forces real-time query, ignores cache
   * ✅ Use this for refresh button to get latest balance
   * ✅ HD Wallets: Scans ALL 40 addresses (20 receive + 20 change) - BlueWallet standard
   * ✅ WIF/Watch-Only: Queries single address
   */
  static async getActiveWalletBalanceLive(): Promise<WalletBalance | null> {
    const activeWallet = await WalletStorageService.getActiveWallet();
    
    if (!activeWallet) {
      console.log('⚠️ No active wallet found');
      return null;
    }

    // Defensive checks for wallet structure
    if (!activeWallet.btc || !activeWallet.itc) {
      console.error('⚠️ Wallet missing btc/itc data:', activeWallet);
      return null;
    }

    console.log('🔴 Fetching LIVE balances directly from blockchain...');

    const isHDWallet = activeWallet.walletType === 'hd' && activeWallet.encryptedMnemonic && !activeWallet.watchOnly;

    if (isHDWallet) {
      return await this.getHDWalletBalanceLive(activeWallet);
    } else {
      return await this.getWalletBalance(
        activeWallet.btc.address || '',
        activeWallet.itc.address || '',
        activeWallet.network
      );
    }
  }

  /**
   * Fetch LIVE balance for HD wallet by scanning all 40 addresses
   * Uses discoverWalletUtxos() like the Send screen does
   */
  private static async getHDWalletBalanceLive(wallet: any): Promise<WalletBalance> {
    try {
      // Get PIN from session to decrypt mnemonic
      const { sessionStore } = await import('../stores/sessionStore');
      const pin = await sessionStore.getPin();

      if (!pin) {
        console.warn('⚠️ No PIN in session for HD wallet - falling back to single address query');
        return await this.getWalletBalance(
          wallet.btc.address || '',
          wallet.itc.address || '',
          wallet.network
        );
      }

      // Decrypt mnemonic
      const mnemonic = await WalletStorageService.decryptWalletMnemonic(wallet.id, pin);
      
      // Import crypto services
      const { BTCCrypto } = await import('./crypto/btc');
      const { ITCCrypto } = await import('./crypto/itc');

      // Scan all 40 addresses in parallel (20 receive + 20 change)
      const [btcUtxos, itcUtxos] = await Promise.all([
        BTCCrypto.discoverWalletUtxos(mnemonic, wallet.btc.derivationPath),
        ITCCrypto.discoverWalletUtxos(mnemonic, wallet.itc.derivationPath)
      ]);

      // Sum all UTXOs
      const btcSats = btcUtxos.reduce((sum, utxo) => sum + utxo.value, 0);
      const itcSats = itcUtxos.reduce((sum, utxo) => sum + utxo.value, 0);

      console.log(`✅ HD Wallet balance (all 40 addresses scanned):`);
      console.log(`   BTC: ${btcSats} sats (${btcUtxos.length} UTXOs)`);
      console.log(`   ITC: ${itcSats} sats (${itcUtxos.length} UTXOs)`);

      return {
        btc: {
          confirmed: btcSats,
          unconfirmed: 0,
          total: btcSats,
          totalBTC: btcSats / 1e8
        },
        itc: {
          confirmed: itcSats,
          unconfirmed: 0,
          total: itcSats,
          totalITC: itcSats / 1e8
        }
      };
    } catch (error) {
      console.error('❌ HD wallet balance scan failed:', error);
      // Fallback to single address query
      console.log('⚠️ Falling back to single address query');
      return await this.getWalletBalance(
        wallet.btc.address || '',
        wallet.itc.address || '',
        wallet.network
      );
    }
  }

  /**
   * Fetch balance for active wallet
   * ✅ INSTANT: Shows live ElectrumX balance immediately (non-blocking)
   * ✅ Background indexer runs separately for transaction history
   * ✅ Watch-only wallets: Direct ElectrumX query (no PIN needed)
   */
  static async getActiveWalletBalance(): Promise<WalletBalance | null> {
    const activeWallet = await WalletStorageService.getActiveWallet();
    
    if (!activeWallet) {
      console.log('⚠️ No active wallet found');
      return null;
    }

    // Defensive checks for wallet structure
    if (!activeWallet.btc || !activeWallet.itc) {
      console.error('⚠️ Wallet missing btc/itc data:', activeWallet);
      return null;
    }

    // 👁️ WATCH-ONLY MODE: Use direct ElectrumX query (no indexer, no PIN)
    if (activeWallet.watchOnly) {
      console.log('👁️ ========== WATCH-ONLY WALLET DETECTED ==========');
      console.log('   Label:', activeWallet.label);
      console.log('   BTC address:', activeWallet.btc?.address || '❌ EMPTY');
      console.log('   ITC address:', activeWallet.itc?.address || '❌ EMPTY');
      console.log('   Using direct ElectrumX balance query (no indexer, no PIN)');
      console.log('👁️ ===============================================');
      
      // Defensive check: Ensure at least one address exists
      if (!activeWallet.btc?.address && !activeWallet.itc?.address) {
        console.error('❌ CRITICAL: Watch-only wallet has NO addresses! Cannot fetch balance.');
        console.error('   This wallet is broken - it needs at least one BTC or ITC address');
        return {
          btc: { confirmed: 0, unconfirmed: 0, total: 0, totalBTC: 0 },
          itc: { confirmed: 0, unconfirmed: 0, total: 0, totalITC: 0 }
        };
      }
      
      try {
        const balance = await this.getActiveWalletBalanceLive();
        console.log('✅ Watch-only balance fetched successfully');
        return balance;
      } catch (error) {
        console.error('❌ Watch-only balance fetch FAILED:', error);
        throw error;
      }
    }

    // 🚀 NEW STRATEGY: Always show LIVE balance immediately (non-blocking)
    // The indexer runs in background to build transaction history
    console.log('⚡ Fetching INSTANT live balance from ElectrumX (non-blocking)...');
    
    try {
      const liveBalance = await this.getActiveWalletBalanceLive();
      console.log('✅ Live balance displayed instantly');
      
      // 🔥 Trigger background indexing if needed (non-blocking)
      this.triggerBackgroundIndexing().catch(err => {
        console.warn('⚠️ Background indexing failed (balance still visible):', err);
      });
      
      return liveBalance;
    } catch (error) {
      console.error('❌ Live balance fetch failed:', error);
      
      // Fallback: Try to use cached index if available
      console.log('⚠️ Falling back to cached transaction index...');
      return await this.getBalanceFromIndex();
    }
  }

  /**
   * Trigger background indexing (non-blocking)
   * This builds transaction history without blocking balance display
   */
  private static async triggerBackgroundIndexing(): Promise<void> {
    try {
      const { sessionStore } = await import('../stores/sessionStore');
      const pin = await sessionStore.getPin();
      
      if (!pin) {
        console.log('⚠️ No PIN in session - skipping background indexing');
        return;
      }

      console.log('🔄 Starting background transaction indexing...');
      
      // Trigger sync in background (don't await - let it run async)
      Promise.all([
        TransactionIndexer.syncTransactions('BTC', undefined, pin),
        TransactionIndexer.syncTransactions('ITC', undefined, pin)
      ]).then(() => {
        console.log('✅ Background indexing complete');
      }).catch(err => {
        console.error('❌ Background indexing error:', err);
      });
    } catch (error) {
      console.error('❌ Failed to trigger background indexing:', error);
    }
  }

  /**
   * Get balance from cached transaction index (fallback only)
   */
  private static async getBalanceFromIndex(): Promise<WalletBalance | null> {
    try {
      // Get indexed transactions (which scan ALL addresses including change)
      const [btcTransactions, itcTransactions] = await Promise.all([
        TransactionIndexer.getIndexedTransactions('BTC'),
        TransactionIndexer.getIndexedTransactions('ITC')
      ]);

      // Calculate BTC balance from indexed transactions
      let btcBalance = 0;
      for (const tx of btcTransactions) {
        if (tx.type === 'received') {
          btcBalance += tx.amount;
        } else if (tx.type === 'sent') {
          btcBalance -= (tx.amount + tx.fee);
        }
      }

      // Calculate ITC balance from indexed transactions
      let itcBalance = 0;
      for (const tx of itcTransactions) {
        if (tx.type === 'received') {
          itcBalance += tx.amount;
        } else if (tx.type === 'sent') {
          itcBalance -= (tx.amount + tx.fee);
        }
      }

      const btcSats = Math.max(0, Math.round(btcBalance * 1e8));
      const itcSats = Math.max(0, Math.round(itcBalance * 1e8));

      console.log('✅ Balance from indexer:');
      console.log('  BTC:', btcBalance.toFixed(8), 'BTC (', btcSats, 'sats )');
      console.log('  ITC:', itcBalance.toFixed(8), 'ITC (', itcSats, 'sats )');

      return {
        btc: {
          confirmed: btcSats,
          unconfirmed: 0,
          total: btcSats,
          totalBTC: btcBalance
        },
        itc: {
          confirmed: itcSats,
          unconfirmed: 0,
          total: itcSats,
          totalITC: itcBalance
        }
      };
    } catch (error) {
      console.error('❌ Failed to get balance from indexer:', error);
      
      // Return zero balance as ultimate fallback
      return {
        btc: { confirmed: 0, unconfirmed: 0, total: 0, totalBTC: 0 },
        itc: { confirmed: 0, unconfirmed: 0, total: 0, totalITC: 0 }
      };
    }
  }

  /**
   * Fetch balance directly from ElectrumX servers
   */
  private static async fetchBalanceFromElectrum(
    address: string,
    coin: 'BTC' | 'ITC',
    retryCount = 0
  ): Promise<{ confirmed: number; unconfirmed: number }> {
    try {
      console.log(`🔍 Fetching ${coin} balance for:`, address, retryCount > 0 ? `(retry ${retryCount})` : '');
      
      const manager = ElectrumConnectionManager.getInstance();
      const client = await manager.getClient(coin);
      
      const balance = await client.getBalance(address);
      
      console.log(`✅ ${coin} balance:`, balance);
      
      return {
        confirmed: Math.floor(balance.confirmed * 1e8),
        unconfirmed: Math.floor(balance.unconfirmed * 1e8)
      };
    } catch (error) {
      console.error(`❌ ${coin} balance fetch failed:`, error);
      console.error(`   Error details:`, error instanceof Error ? error.message : String(error));
      
      if (retryCount < 1) {
        console.log(`🔄 Retrying ${coin} balance fetch in 2s...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
        return this.fetchBalanceFromElectrum(address, coin, retryCount + 1);
      }
      
      return { confirmed: 0, unconfirmed: 0 };
    }
  }

  /**
   * Fetch balance for specific addresses
   */
  static async getWalletBalance(
    btcAddress: string,
    itcAddress: string,
    network: 'mainnet' | 'testnet' = 'mainnet'
  ): Promise<WalletBalance> {
    console.log('📊 Fetching balances from ElectrumX servers...');
    console.log('  BTC:', btcAddress || '(empty)');
    console.log('  ITC:', itcAddress || '(empty)');

    try {
      // Fetch balances in parallel
      const promises: Promise<{ confirmed: number; unconfirmed: number }>[] = [];
      
      // BTC balance (only if address exists)
      if (btcAddress && btcAddress.trim()) {
        promises.push(this.fetchBalanceFromElectrum(btcAddress, 'BTC'));
      } else {
        promises.push(Promise.resolve({ confirmed: 0, unconfirmed: 0 }));
      }
      
      // ITC balance (only if address exists)
      if (itcAddress && itcAddress.trim()) {
        promises.push(this.fetchBalanceFromElectrum(itcAddress, 'ITC'));
      } else {
        promises.push(Promise.resolve({ confirmed: 0, unconfirmed: 0 }));
      }
      
      const [btcBalance, itcBalance] = await Promise.all(promises);

      const result = {
        btc: {
          confirmed: btcBalance.confirmed,
          unconfirmed: btcBalance.unconfirmed,
          total: btcBalance.confirmed + btcBalance.unconfirmed,
          totalBTC: (btcBalance.confirmed + btcBalance.unconfirmed) / 100000000
        },
        itc: {
          confirmed: itcBalance.confirmed,
          unconfirmed: itcBalance.unconfirmed,
          total: itcBalance.confirmed + itcBalance.unconfirmed,
          totalITC: (itcBalance.confirmed + itcBalance.unconfirmed) / 100000000
        }
      };

      console.log('✅ Balances fetched:');
      console.log('  BTC:', result.btc.totalBTC, 'BTC');
      console.log('  ITC:', result.itc.totalITC, 'ITC');

      return result;
    } catch (error) {
      console.error('❌ Failed to fetch balances:', error);
      throw error;
    }
  }

  /**
   * Get USD value of balances (requires price data)
   */
  static calculateUSDValue(
    balance: WalletBalance,
    btcPrice: number,
    itcPrice: number
  ): { btcUSD: number; itcUSD: number; totalUSD: number } {
    const btcUSD = balance.btc.totalBTC * btcPrice;
    const itcUSD = balance.itc.totalITC * itcPrice;
    
    return {
      btcUSD,
      itcUSD,
      totalUSD: btcUSD + itcUSD
    };
  }

  /**
   * Get transaction history for active wallet
   */
  static async getActiveWalletHistory(): Promise<{
    btc: any[];
    itc: any[];
  } | null> {
    const activeWallet = await WalletStorageService.getActiveWallet();
    
    if (!activeWallet) {
      console.log('⚠️ No active wallet found');
      return null;
    }

    if (!activeWallet.btc || !activeWallet.itc) {
      console.error('⚠️ Wallet missing btc/itc data:', activeWallet);
      return null;
    }

    return await this.getTransactionHistory(
      activeWallet.btc.address || '',
      activeWallet.itc.address || ''
    );
  }

  /**
   * Fetch transaction history directly from ElectrumX
   */
  static async getTransactionHistory(
    btcAddress: string,
    itcAddress: string
  ): Promise<{ btc: any[]; itc: any[] }> {
    console.log('📜 Fetching transaction history from ElectrumX...');
    console.log('  BTC:', btcAddress || '(empty)');
    console.log('  ITC:', itcAddress || '(empty)');

    try {
      const manager = ElectrumConnectionManager.getInstance();
      const promises: Promise<any[]>[] = [];

      // BTC history
      if (btcAddress && btcAddress.trim()) {
        promises.push(
          manager.getClient('BTC').then(client => client.getHistory(btcAddress))
        );
      } else {
        promises.push(Promise.resolve([]));
      }

      // ITC history
      if (itcAddress && itcAddress.trim()) {
        promises.push(
          manager.getClient('ITC').then(client => client.getHistory(itcAddress))
        );
      } else {
        promises.push(Promise.resolve([]));
      }

      const [btcHistory, itcHistory] = await Promise.all(promises);

      console.log('✅ Transaction history fetched:');
      console.log('  BTC:', btcHistory.length, 'transactions');
      console.log('  ITC:', itcHistory.length, 'transactions');

      return {
        btc: btcHistory,
        itc: itcHistory
      };
    } catch (error) {
      console.error('❌ Failed to fetch transaction history:', error);
      throw error;
    }
  }
}

