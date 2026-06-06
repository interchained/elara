// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Multi-Wallet Storage System
 * Manages multiple encrypted wallets with unified PIN/passkey authentication
 * 
 * Storage: Secure encrypted storage via @capacitor/preferences
 * - iOS: Keychain (native encryption)
 * - Android: EncryptedSharedPreferences (AES-256)
 * - Web: localStorage fallback
 */

import { EncryptionService } from './encryption';
import { SecureStorage } from './secureStorage';

export type WalletType = 'lightning' | 'hd';

export interface WalletData {
  id: string;
  label: string;
  network: 'mainnet' | 'testnet';
  walletType: WalletType;
  encryptedMnemonic: string; // Can be empty for WIF-only wallets
  createdAt: number;
  lastAccessedAt: number;
  watchOnly?: boolean; // True for watch-only wallets (no send capability)
  
  isPremium?: boolean;
  subscriptionType?: 'monthly' | 'annual';
  subscriptionExpiry?: number;
  subscriptionProductId?: string;
  
  btc: {
    address: string;
    changeAddress?: string;
    receiveIndex?: number; // Current receive address index (incremented on each "Receive" click)
    changeIndex?: number; // PRIVACY: Current change address index (incremented after each send)
    derivationPath?: string; // Custom derivation path (for legacy wallets)
    encryptedWif?: string; // Encrypted WIF key (for WIF imports)
  };
  itc: {
    address: string;
    changeAddress?: string;
    receiveIndex?: number; // Current receive address index (incremented on each "Receive" click)
    changeIndex?: number; // PRIVACY: Current change address index (incremented after each send)
    derivationPath?: string; // Custom derivation path (for Blue Wallet fork compatibility)
    encryptedWif?: string; // Encrypted WIF key (for WIF imports)
  };
}

export interface WalletCollection {
  wallets: WalletData[];
  activeWalletId: string | null;
  version: number;
}

const STORAGE_KEY = 'elara_wallet_collection';
const VERSION = 5; // v5: Blue Wallet 20+20 full compliance with auto-detection on import

export class WalletStorageService {
  /**
   * Initialize wallet collection (first time setup)
   */
  static async initializeCollection(): Promise<void> {
    const collection: WalletCollection = {
      wallets: [],
      activeWalletId: null,
      version: VERSION
    };
    await SecureStorage.set(STORAGE_KEY, collection);
    console.log('✅ Wallet collection initialized');
  }

  /**
   * Clear all wallet data (for logout/security)
   * SECURITY: This permanently deletes all wallets and settings
   */
  static async clearAllData(): Promise<void> {
    console.log('🔒 Clearing all wallet data for security...');
    
    // 🔌 Disconnect ElectrumX connections first
    try {
      const { ElectrumConnectionManager } = await import('../services/directElectrumClient');
      await ElectrumConnectionManager.getInstance().disconnectAll();
      console.log('🔌 ElectrumX connections cleared for logout');
    } catch (error) {
      console.warn('⚠️ Could not disconnect ElectrumX:', error);
    }
    
    // 🗑️ Clear ALL localStorage (transaction indexes, caches, etc.)
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('elara_') || key.startsWith('electrum_'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
      console.log(`🗑️ Cleared ${keysToRemove.length} localStorage keys`);
    } catch (error) {
      console.warn('⚠️ Could not clear localStorage:', error);
    }
    
    // Get all keys from SecureStorage
    const allKeys = await SecureStorage.keys();
    
    // Remove Elara-specific keys
    const keysToRemove = allKeys.filter(key => 
      key === STORAGE_KEY || 
      key.startsWith('elara_') ||
      key.startsWith('electrum_') ||
      key.includes('electrum_server')
    );
    
    for (const key of keysToRemove) {
      await SecureStorage.remove(key);
    }
    
    console.log(`✅ Cleared ${keysToRemove.length} SecureStorage keys`);
  }

  /**
   * Get the entire wallet collection
   */
  static async getCollection(): Promise<WalletCollection> {
    const collection = await SecureStorage.get<WalletCollection>(STORAGE_KEY);
    
    if (!collection) {
      // Auto-initialize if not exists
      await this.initializeCollection();
      return {
        wallets: [],
        activeWalletId: null,
        version: VERSION
      };
    }

    try {
      // Migration logic (if needed in future)
      if (collection.version < VERSION) {
        for (const w of collection.wallets) {
          if (!w.walletType) {
            w.walletType = w.encryptedMnemonic && !w.watchOnly ? 'hd' : 'lightning';
          }
        }
        collection.version = VERSION;
        await this.saveCollection(collection);
      }
      
      return collection;
    } catch (error) {
      console.error('❌ Failed to parse wallet collection:', error);
      // Reset on corruption
      await this.initializeCollection();
      return {
        wallets: [],
        activeWalletId: null,
        version: VERSION
      };
    }
  }

  /**
   * Save the entire wallet collection
   */
  static async saveCollection(collection: WalletCollection): Promise<void> {
    await SecureStorage.set(STORAGE_KEY, collection);
  }

  /**
   * Add a new wallet to the collection (with both BTC and ITC)
   */
  static async addWallet(
    mnemonic: string,
    pin: string,
    label: string,
    btcAddress: string,
    itcAddress: string,
    network: 'mainnet' | 'testnet' = 'mainnet',
    btcChangeAddress?: string,
    itcChangeAddress?: string,
    btcDerivationPath?: string,
    itcDerivationPath?: string,
    btcWif?: string,
    itcWif?: string,
    walletType: WalletType = 'lightning'
  ): Promise<string> {
    const collection = await this.getCollection();

    const encryptedMnemonic = mnemonic ? await EncryptionService.encrypt(mnemonic, pin) : '';
    
    const encryptedBtcWif = btcWif ? await EncryptionService.encrypt(btcWif, pin) : undefined;
    const encryptedItcWif = itcWif ? await EncryptionService.encrypt(itcWif, pin) : undefined;

    const wallet: WalletData = {
      id: this.generateWalletId(),
      label: label || `Wallet ${collection.wallets.length + 1}`,
      network,
      walletType,
      encryptedMnemonic,
      createdAt: Date.now(),
      lastAccessedAt: Date.now(),
      btc: {
        address: btcAddress,
        changeAddress: btcChangeAddress,
        receiveIndex: 0,
        changeIndex: 0,
        derivationPath: btcDerivationPath,
        encryptedWif: encryptedBtcWif
      },
      itc: {
        address: itcAddress,
        changeAddress: itcChangeAddress,
        receiveIndex: 0,
        changeIndex: 0,
        derivationPath: itcDerivationPath,
        encryptedWif: encryptedItcWif
      }
    };

    collection.wallets.push(wallet);
    
    // Set as active if it's the first wallet
    if (collection.wallets.length === 1) {
      collection.activeWalletId = wallet.id;
    }

    await this.saveCollection(collection);
    console.log(`✅ Wallet added: ${wallet.label} (${wallet.id})`);
    console.log(`   BTC: ${btcAddress}`);
    console.log(`   ITC: ${itcAddress}`);

    return wallet.id;
  }

  /**
   * Add a watch-only wallet (read-only, no sending)
   */
  static async addWatchOnlyWallet(
    label: string,
    btcAddress: string | null,
    itcAddress: string | null,
    network: 'mainnet' | 'testnet' = 'mainnet'
  ): Promise<string> {
    const collection = await this.getCollection();

    // Watch-only wallets don't have mnemonic
    const wallet: WalletData = {
      id: this.generateWalletId(),
      label: label || `Watch-Only ${collection.wallets.length + 1}`,
      network,
      walletType: 'lightning',
      encryptedMnemonic: '',
      createdAt: Date.now(),
      lastAccessedAt: Date.now(),
      watchOnly: true,
      btc: {
        address: btcAddress || '', // Store BTC address or empty string (checked in Dashboard)
        receiveIndex: 0,
        changeIndex: 0 // PRIVACY: Initialize change address index (watch-only wallets can't send)
      },
      itc: {
        address: itcAddress || '', // Store ITC address or empty string (checked in Dashboard)
        receiveIndex: 0,
        changeIndex: 0 // PRIVACY: Initialize change address index (watch-only wallets can't send)
      }
    };

    collection.wallets.push(wallet);
    
    // Set as active if it's the first wallet
    if (collection.wallets.length === 1) {
      collection.activeWalletId = wallet.id;
    }

    await this.saveCollection(collection);
    console.log(`👁️ Watch-only wallet added: ${wallet.label} (${wallet.id})`);
    if (btcAddress) console.log(`   BTC: ${btcAddress}`);
    if (itcAddress) console.log(`   ITC: ${itcAddress}`);

    return wallet.id;
  }

  /**
   * Get all wallets
   */
  static async getAllWallets(): Promise<WalletData[]> {
    const collection = await this.getCollection();
    return collection.wallets;
  }

  /**
   * Get a specific wallet by ID
   */
  static async getWallet(walletId: string): Promise<WalletData | null> {
    const collection = await this.getCollection();
    return collection.wallets.find(w => w.id === walletId) || null;
  }

  /**
   * Get the active wallet
   */
  static async getActiveWallet(): Promise<WalletData | null> {
    const collection = await this.getCollection();
    if (!collection.activeWalletId) return null;
    return await this.getWallet(collection.activeWalletId);
  }

  /**
   * Set the active wallet
   */
  static async setActiveWallet(walletId: string): Promise<boolean> {
    const collection = await this.getCollection();
    const wallet = collection.wallets.find(w => w.id === walletId);
    
    if (!wallet) {
      console.error(`❌ Wallet not found: ${walletId}`);
      return false;
    }

    const previousWalletId = collection.activeWalletId;
    collection.activeWalletId = walletId;
    wallet.lastAccessedAt = Date.now();
    await this.saveCollection(collection);
    
    // 🔄 Disconnect ElectrumX to force fresh connections for new wallet
    try {
      const { ElectrumConnectionManager } = await import('../services/directElectrumClient');
      await ElectrumConnectionManager.getInstance().disconnectAll();
      console.log('🔌 ElectrumX connections reset for wallet switch');
    } catch (error) {
      console.warn('⚠️ Could not disconnect ElectrumX (may not be initialized yet):', error);
    }
    
    // ✅ MULTI-WALLET: Keep all wallet caches intact, just switch active wallet
    // localStorage is already wallet-specific: elara_tx_index_${walletId}_${coin}
    console.log(`✅ Switched to wallet: ${wallet.label} (cache preserved for all wallets)`);
    
    console.log(`✅ Active wallet set: ${wallet.label}`);
    return true;
  }

  /**
   * Update wallet label
   */
  static async updateWalletLabel(walletId: string, newLabel: string): Promise<boolean> {
    const collection = await this.getCollection();
    const wallet = collection.wallets.find(w => w.id === walletId);
    
    if (!wallet) return false;

    wallet.label = newLabel;
    await this.saveCollection(collection);
    return true;
  }

  /**
   * Delete a wallet (with confirmation)
   */
  static async deleteWallet(walletId: string): Promise<boolean> {
    const collection = await this.getCollection();
    const index = collection.wallets.findIndex(w => w.id === walletId);
    
    if (index === -1) return false;

    const deletedWallet = collection.wallets[index];
    collection.wallets.splice(index, 1);

    // If deleted wallet was active, switch to another
    if (collection.activeWalletId === walletId) {
      collection.activeWalletId = collection.wallets.length > 0 
        ? collection.wallets[0].id 
        : null;
    }

    await this.saveCollection(collection);
    console.log(`🗑️ Wallet deleted: ${deletedWallet.label}`);
    return true;
  }

  /**
   * Decrypt a wallet's mnemonic
   */
  static async decryptWalletMnemonic(walletId: string, pin: string): Promise<string> {
    const wallet = await this.getWallet(walletId);
    
    if (!wallet) {
      throw new Error('Wallet not found');
    }

    try {
      const mnemonic = await EncryptionService.decrypt(wallet.encryptedMnemonic, pin);
      console.log(`🔓 Wallet decrypted: ${wallet.label}`);
      return mnemonic;
    } catch (error) {
      console.error('❌ Failed to decrypt wallet:', error);
      throw new Error('Incorrect PIN or corrupted wallet data');
    }
  }

  /**
   * Check if any wallets exist
   */
  static async hasWallets(): Promise<boolean> {
    const collection = await this.getCollection();
    return collection.wallets.length > 0;
  }

  /**
   * Get wallet count
   */
  static async getWalletCount(): Promise<number> {
    const collection = await this.getCollection();
    return collection.wallets.length;
  }

  /**
   * Clear all wallets (DANGER - use with confirmation)
   */
  static async clearAllWallets(): Promise<void> {
    await this.initializeCollection();
    console.log('🗑️ All wallets cleared');
  }

  /**
   * Generate a unique wallet ID
   */
  private static generateWalletId(): string {
    return `wallet_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Update change address index for privacy (HD wallet change address rotation)
   * @param coin - 'BTC' or 'ITC'
   * @param newIndex - New change address index
   */
  static async updateChangeIndex(coin: 'BTC' | 'ITC', newIndex: number): Promise<void> {
    const collection = await this.getCollection();
    const wallet = collection.wallets.find(w => w.id === collection.activeWalletId);
    
    if (!wallet) {
      throw new Error('No active wallet');
    }

    // Update change index for the coin
    if (coin === 'BTC') {
      wallet.btc.changeIndex = newIndex;
    } else {
      wallet.itc.changeIndex = newIndex;
    }

    wallet.lastAccessedAt = Date.now();
    await this.saveCollection(collection);
    console.log(`🔑 Updated ${coin} changeIndex to ${newIndex} for wallet ${wallet.label}`);
  }

  /**
   * Export wallet collection (for backup)
   */
  static async exportCollection(): Promise<string> {
    const collection = await this.getCollection();
    return JSON.stringify(collection, null, 2);
  }

  /**
   * Import wallet collection (from backup)
   */
  static async importCollection(data: string): Promise<boolean> {
    try {
      const collection: WalletCollection = JSON.parse(data);
      
      // Validate structure
      if (!collection.wallets || !Array.isArray(collection.wallets)) {
        throw new Error('Invalid collection format');
      }

      await this.saveCollection(collection);
      console.log(`✅ Imported ${collection.wallets.length} wallets`);
      return true;
    } catch (error) {
      console.error('❌ Import failed:', error);
      return false;
    }
  }

  /**
   * Update premium subscription status for the active wallet
   */
  static async updatePremiumStatus(
    isPremium: boolean,
    subscriptionType?: 'monthly' | 'annual',
    subscriptionExpiry?: number,
    subscriptionProductId?: string
  ): Promise<boolean> {
    const collection = await this.getCollection();
    const wallet = collection.wallets.find(w => w.id === collection.activeWalletId);
    
    if (!wallet) {
      console.error('❌ No active wallet found');
      return false;
    }

    wallet.isPremium = isPremium;
    wallet.subscriptionType = subscriptionType;
    wallet.subscriptionExpiry = subscriptionExpiry;
    wallet.subscriptionProductId = subscriptionProductId;
    wallet.lastAccessedAt = Date.now();

    await this.saveCollection(collection);
    console.log(`✅ Premium status updated: ${isPremium ? 'ACTIVE' : 'INACTIVE'} (${wallet.label})`);
    if (isPremium) {
      console.log(`   Type: ${subscriptionType}, Expires: ${new Date(subscriptionExpiry || 0).toLocaleDateString()}`);
    }
    
    return true;
  }

  /**
   * Check if active wallet has premium subscription
   */
  static async isPremiumActive(): Promise<boolean> {
    const wallet = await this.getActiveWallet();
    if (!wallet || !wallet.isPremium) return false;

    // Check if subscription has expired
    if (wallet.subscriptionExpiry && wallet.subscriptionExpiry < Date.now()) {
      console.log('⚠️ Premium subscription expired, reverting to free tier');
      await this.updatePremiumStatus(false);
      return false;
    }

    return true;
  }

  /**
   * Get premium subscription details for active wallet
   */
  static async getPremiumDetails(): Promise<{
    isPremium: boolean;
    subscriptionType?: 'monthly' | 'annual';
    subscriptionExpiry?: number;
    daysRemaining?: number;
  } | null> {
    const wallet = await this.getActiveWallet();
    if (!wallet) return null;

    const isPremium = await this.isPremiumActive();
    
    if (!isPremium) {
      return {
        isPremium: false
      };
    }

    const daysRemaining = wallet.subscriptionExpiry 
      ? Math.ceil((wallet.subscriptionExpiry - Date.now()) / (1000 * 60 * 60 * 24))
      : undefined;

    return {
      isPremium,
      subscriptionType: wallet.subscriptionType,
      subscriptionExpiry: wallet.subscriptionExpiry,
      daysRemaining
    };
  }

  /**
   * Cancel premium subscription (revert to free tier)
   */
  static async cancelPremium(): Promise<boolean> {
    return await this.updatePremiumStatus(false);
  }

  /**
   * Get next receive address (increments index and derives new address)
   * CRITICAL: Call this every time user clicks "Receive" to generate new address
   * ROTATION: Wraps back to 0 after reaching Blue Wallet gap limit (20 addresses)
   */
  static async getNextReceiveAddress(
    coin: 'BTC' | 'ITC',
    pin: string
  ): Promise<{ address: string; index: number }> {
    const wallet = await this.getActiveWallet();
    if (!wallet) {
      throw new Error('No active wallet found');
    }

    const coinData = coin === 'BTC' ? wallet.btc : wallet.itc;

    if (wallet.walletType === 'lightning') {
      return { address: coinData.address, index: 0 };
    }
    
    const BLUE_WALLET_GAP_LIMIT = 20;
    const currentIndex = coinData.receiveIndex || 0;
    const newIndex = (currentIndex + 1) % BLUE_WALLET_GAP_LIMIT;
    
    const mnemonic = await this.decryptWalletMnemonic(wallet.id, pin);
    
    let newAddress: string;
    if (coin === 'BTC') {
      const { BTCCrypto } = await import('../services/crypto/btc');
      const derived = BTCCrypto.walletFromMnemonic(mnemonic, newIndex);
      newAddress = derived.address;
    } else {
      const { ITCCrypto } = await import('../services/crypto/itc');
      const derived = ITCCrypto.walletFromMnemonic(mnemonic, newIndex, coinData.derivationPath);
      newAddress = derived.address;
    }
    
    const collection = await this.getCollection();
    const walletToUpdate = collection.wallets.find(w => w.id === wallet.id);
    if (!walletToUpdate) {
      throw new Error('Wallet not found in collection');
    }
    
    if (coin === 'BTC') {
      walletToUpdate.btc.address = newAddress;
      walletToUpdate.btc.receiveIndex = newIndex;
    } else {
      walletToUpdate.itc.address = newAddress;
      walletToUpdate.itc.receiveIndex = newIndex;
    }
    
    walletToUpdate.lastAccessedAt = Date.now();
    await this.saveCollection(collection);
    
    return { address: newAddress, index: newIndex };
  }

  /**
   * Increment change address index (call after successful transaction send)
   * CRITICAL: Call this after EVERY successful send to rotate change addresses
   * ROTATION: Wraps back to 0 after reaching Blue Wallet gap limit (20 addresses)
   */
  static async incrementChangeIndex(
    coin: 'BTC' | 'ITC'
  ): Promise<number> {
    const wallet = await this.getActiveWallet();
    if (!wallet) {
      throw new Error('No active wallet found');
    }

    if (wallet.walletType === 'lightning') {
      return 0;
    }

    const collection = await this.getCollection();
    const walletToUpdate = collection.wallets.find(w => w.id === wallet.id);
    if (!walletToUpdate) {
      throw new Error('Wallet not found in collection');
    }
    
    const BLUE_WALLET_GAP_LIMIT = 20;
    const coinData = coin === 'BTC' ? walletToUpdate.btc : walletToUpdate.itc;
    const currentIndex = coinData.changeIndex || 0;
    const newIndex = (currentIndex + 1) % BLUE_WALLET_GAP_LIMIT;
    
    if (coin === 'BTC') {
      walletToUpdate.btc.changeIndex = newIndex;
    } else {
      walletToUpdate.itc.changeIndex = newIndex;
    }
    
    walletToUpdate.lastAccessedAt = Date.now();
    await this.saveCollection(collection);
    
    return newIndex;
  }
}
