// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Wallet Store - Centralized active wallet state management
 * Single source of truth for active wallet - eliminates race conditions
 */

import { writable, derived, get } from 'svelte/store';
import { WalletStorageService, type WalletData } from '../utils/walletStorage';

interface WalletState {
  activeWallet: WalletData | null;
  isLoading: boolean;
  lastUpdated: number;
}

function createWalletStore() {
  const { subscribe, set, update } = writable<WalletState>({
    activeWallet: null,
    isLoading: false,
    lastUpdated: Date.now()
  });

  let pollInterval: number | null = null;

  return {
    subscribe,

    /**
     * Initialize wallet store - load active wallet and start polling
     */
    async init() {
      await this.refresh();
      
      // Poll for wallet changes every second (centralized, no duplicates)
      if (pollInterval) clearInterval(pollInterval);
      pollInterval = setInterval(() => {
        this.checkForChanges();
      }, 1000) as unknown as number;
      
      console.log('🏪 Wallet store initialized');
    },

    /**
     * Refresh active wallet from storage
     */
    async refresh() {
      update(state => ({ ...state, isLoading: true }));
      
      try {
        const wallet = await WalletStorageService.getActiveWallet();
        
        set({
          activeWallet: wallet,
          isLoading: false,
          lastUpdated: Date.now()
        });
        
        console.log('🔄 Wallet store refreshed:', wallet?.label || 'No wallet');
      } catch (error) {
        console.error('❌ Failed to refresh wallet store:', error);
        update(state => ({ ...state, isLoading: false }));
      }
    },

    /**
     * Check for wallet changes (called by poll interval)
     */
    async checkForChanges() {
      const currentState = get({ subscribe });
      const latestWallet = await WalletStorageService.getActiveWallet();
      
      if (latestWallet?.id !== currentState.activeWallet?.id) {
        console.log('🔄 Wallet switch detected in store:', 
          currentState.activeWallet?.label, '→', latestWallet?.label);
        
        set({
          activeWallet: latestWallet,
          isLoading: false,
          lastUpdated: Date.now()
        });
      }
    },

    /**
     * Manually set active wallet (after switching in UI)
     */
    async setActiveWallet(walletId: string) {
      const success = await WalletStorageService.setActiveWallet(walletId);
      if (success) {
        await this.refresh();
      }
      return success;
    },

    /**
     * Stop polling (cleanup)
     */
    destroy() {
      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
      }
      console.log('🏪 Wallet store destroyed');
    }
  };
}

export const walletStore = createWalletStore();

// Derived stores for convenience
export const activeWallet = derived(walletStore, $state => $state.activeWallet);
export const activeWalletId = derived(walletStore, $state => $state.activeWallet?.id || null);
export const isWalletLoading = derived(walletStore, $state => $state.isLoading);
