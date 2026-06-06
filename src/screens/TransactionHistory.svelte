<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import Card from '../components/Card.svelte';
  import Badge from '../components/Badge.svelte';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';
  import { TransactionHistoryService } from '../services/transactionHistory';
  import { activeWallet as activeWalletStore } from '../stores/walletStore';
  import type { Transaction } from '../types/wallet';
  import { ArrowUpRight, ArrowDownLeft, Clock, Inbox, Search, RefreshCw, Loader2 } from 'lucide-svelte';
  import { toastStore } from '../stores/toastStore';

  let transactions: Transaction[] = [];
  let loading = true;
  let refreshing = false;
  let selectedFilter = 'all';
  let searchQuery = '';
  
  // Sync status
  let syncing = false;
  let syncCoin: 'BTC' | 'ITC' | null = null;
  let syncProgress = { current: 0, total: 0 };
  
  // 🏪 Reactive wallet from centralized store
  let currentWalletId: string | null = null;
  let unsubscribeWallet: (() => void) | null = null;

  const filters = [
    { id: 'all', label: 'All' },
    { id: 'sent', label: 'Sent' },
    { id: 'received', label: 'Received' },
    { id: 'pending', label: 'Pending' }
  ];

  onMount(async () => {
    // Set up sync progress listener
    TransactionHistoryService.onSyncProgress = (coin, current, total) => {
      syncing = true;
      syncCoin = coin;
      syncProgress = { current, total };
      
      // Auto-hide when done
      if (current >= total) {
        setTimeout(() => {
          syncing = false;
          syncCoin = null;
        }, 2000);
      }
    };
    
    // 🏪 Subscribe to wallet changes from centralized store
    unsubscribeWallet = activeWalletStore.subscribe(async (wallet) => {
      const previousWalletId = currentWalletId;
      
      if (wallet) {
        currentWalletId = wallet.id;
        
        // 🔄 Wallet switch detected - reload history
        if (previousWalletId && previousWalletId !== currentWalletId) {
          console.log('🔄 [History] Wallet switch:', previousWalletId, '→', currentWalletId);
          await loadHistory();
        } else if (!previousWalletId) {
          // Initial load
          await loadHistory();
        }
      } else {
        currentWalletId = null;
        transactions = [];
      }
    });
  });
  
  onDestroy(() => {
    // Clean up listener
    TransactionHistoryService.onSyncProgress = undefined;
    
    // 🏪 Unsubscribe from wallet store
    if (unsubscribeWallet) {
      unsubscribeWallet();
    }
  });

  async function loadHistory() {
    loading = true;
    try {
      transactions = await TransactionHistoryService.getAllHistory();
      // Only show error toast if we have a wallet but sync actually failed
      // (Don't show error on initial load with no wallet)
    } catch (error) {
      console.error('Failed to load history:', error);
      // Silent fail on initial load - user might not have wallet yet
      // Only log to console, don't spam red error toasts
    } finally {
      loading = false;
    }
  }

  async function handleRefresh() {
    refreshing = true;
    try {
      transactions = await TransactionHistoryService.getAllHistory(true);
      toastStore.success('History refreshed');
    } catch (error) {
      toastStore.error('Refresh failed');
    } finally {
      refreshing = false;
    }
  }

  $: filteredTransactions = transactions.filter(tx => {
    const matchesFilter = selectedFilter === 'all' || 
                         (selectedFilter === 'pending' && tx.status === 'pending') ||
                         (selectedFilter !== 'pending' && tx.type === selectedFilter);
    const matchesSearch = tx.asset.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         tx.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (tx.hash && tx.hash.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  function getTypeIcon(type: string) {
    switch(type) {
      case 'received': return ArrowDownLeft;
      case 'sent': return ArrowUpRight;
      default: return Clock;
    }
  }

  function getTypeColor(type: string): string {
    switch(type) {
      case 'received': return 'var(--success)';
      case 'sent': return 'var(--text-primary)';
      default: return 'var(--warning)';
    }
  }

  function getStatusBadge(status: string): 'success' | 'warning' | 'danger' {
    switch(status) {
      case 'confirmed': return 'success';
      case 'pending': return 'warning';
      default: return 'danger';
    }
  }

  function getExplorerLink(hash: string, asset: string): string {
    if (asset === 'ITC') {
      return `https://explorer.interchained.org/tx/${hash}`;
    } else if (asset === 'BTC') {
      return `https://mempool.space/tx/${hash}`;
    }
    return '#';
  }

  function openExplorer(hash: string, asset: string) {
    const url = getExplorerLink(hash, asset);
    if (url !== '#') {
      window.open(url, '_blank');
    }
  }
</script>

<div class="history-screen" data-testid="screen-history">
  <HoneycombBackground />
  <!-- Header -->
  <div class="header">
    <div class="header-content">
      <div>
        <h1 class="title">Transactions</h1>
        <p class="subtitle">Your complete transaction history</p>
      </div>
      <button 
        class="refresh-btn" 
        class:spinning={refreshing}
        on:click={handleRefresh}
        disabled={refreshing}
        data-testid="button-refresh"
      >
        <RefreshCw size={20} strokeWidth={2.5} />
      </button>
    </div>
    
    <!-- Sync Status Indicator -->
    {#if syncing && syncCoin}
      <div class="sync-status" data-testid="sync-status">
        <Loader2 size={14} class="sync-spinner" />
        <span class="sync-text">
          Syncing {syncCoin} transactions... {syncProgress.current}/{syncProgress.total}
        </span>
      </div>
    {/if}
  </div>

  <!-- Search -->
  <div class="search-bar">
    <span class="search-icon-wrapper">
      <Search size={18} strokeWidth={2.5} class="search-icon" />
    </span>
    <input
      type="text"
      class="search-input"
      placeholder="Search transactions..."
      bind:value={searchQuery}
      data-testid="input-search"
    />
  </div>

  <!-- Filters -->
  <div class="filters">
    {#each filters as filter}
      <button
        class="filter-btn {selectedFilter === filter.id ? 'active' : ''}"
        on:click={() => selectedFilter = filter.id}
        data-testid="filter-{filter.id}"
      >
        {filter.label}
      </button>
    {/each}
  </div>

  <!-- Transaction List -->
  <div class="transaction-list">
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <p>Loading transactions...</p>
      </div>
    {:else if filteredTransactions.length === 0}
      <div class="empty-state">
        <div class="empty-icon-wrapper">
          <Inbox size={48} strokeWidth={2} class="empty-icon" />
        </div>
        <div class="empty-text">No transactions found</div>
      </div>
    {:else}
      {#each filteredTransactions as tx}
        <Card glass={true} padding="sm" clickable={true}>
          <div class="transaction-item" data-testid="transaction-{tx.id}">
            <div class="tx-icon-wrapper" style="color: {getTypeColor(tx.type)}">
              <svelte:component this={getTypeIcon(tx.type)} size={20} strokeWidth={2.5} class="tx-icon" />
            </div>
            
            <div class="tx-info">
              <div class="tx-header">
                <span class="tx-type">{tx.type === 'received' ? 'Received' : 'Sent'} {tx.asset}</span>
                <Badge variant={getStatusBadge(tx.status)}>
                  {tx.status}
                </Badge>
              </div>
              
              <div class="tx-details">
                {#if tx.hash}
                  <button
                    class="tx-hash-link"
                    on:click={() => openExplorer(tx.hash, tx.asset)}
                    data-testid="link-txhash-{tx.id}"
                  >
                    {tx.hash.substring(0, 12)}...{tx.hash.substring(tx.hash.length - 8)}
                  </button>
                {:else}
                  <div class="tx-address">
                    {tx.address.substring(0, 12)}...{tx.address.substring(tx.address.length - 8)}
                  </div>
                {/if}
                <div class="tx-date">
                  {tx.timestamp.toLocaleDateString()} · {tx.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  {#if tx.confirmations !== undefined && tx.confirmations > 0}
                    · {tx.confirmations} confirmations
                  {/if}
                </div>
              </div>
            </div>

            <div class="tx-amount" style="color: {getTypeColor(tx.type)}">
              {tx.type === 'received' ? '+' : '-'}{tx.amount.toFixed(8)} {tx.asset}
              {#if tx.fee > 0}
                <div class="tx-amount-usd">
                  Fee: {tx.fee.toFixed(8)}
                </div>
              {/if}
            </div>
          </div>
        </Card>
      {/each}
    {/if}
  </div>
</div>

<style>
  .history-screen {
    position: relative;
    padding: 24px;
    max-width: 480px;
    margin: 0 auto;
    min-height: 100vh;
    padding-bottom: 100px;
    background: #0A0A0F;
    overflow: hidden;
  }

  .header {
    margin-bottom: 24px;
    position: relative;
    z-index: 1;
  }

  .header-content {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
  }

  .title {
    font-size: 28px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 8px 0;
  }

  .subtitle {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0;
  }

  .refresh-btn {
    background: linear-gradient(135deg, rgba(0, 212, 255, 0.2), rgba(0, 128, 255, 0.2));
    border: 2px solid rgba(0, 212, 255, 0.3);
    border-radius: 12px;
    padding: 10px;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .refresh-btn:hover:not(:disabled) {
    background: linear-gradient(135deg, rgba(0, 212, 255, 0.3), rgba(0, 128, 255, 0.3));
    box-shadow: 0 0 20px rgba(0, 212, 255, 0.5);
    transform: scale(1.05);
  }

  .refresh-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .refresh-btn.spinning {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  .loading-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 60px 20px;
  }

  .spinner {
    width: 40px;
    height: 40px;
    border: 3px solid rgba(255, 215, 0, 0.2);
    border-top-color: #FFD700;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  .loading-state p {
    color: rgba(255, 255, 255, 0.6);
    font-size: 14px;
  }

  .search-bar {
    position: relative;
    margin-bottom: 20px;
  }

  .search-icon-wrapper {
    position: absolute;
    left: 16px;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .search-icon {
    color: rgba(255, 215, 0, 0.5);
    filter: drop-shadow(0 0 4px rgba(255, 215, 0, 0.3));
  }

  .search-input {
    width: 100%;
    padding: 12px 16px 12px 48px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    color: var(--text-primary);
    font-size: 14px;
    transition: all 0.2s ease;
  }

  .search-input:focus {
    outline: none;
    border-color: var(--accent);
    background: rgba(255, 255, 255, 0.08);
  }

  .filters {
    display: flex;
    gap: 8px;
    margin-bottom: 24px;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  .filter-btn {
    padding: 8px 16px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 20px;
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
    white-space: nowrap;
  }

  .filter-btn:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .filter-btn.active {
    background: linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(0, 128, 255, 0.2));
    border-color: var(--accent);
    color: var(--accent);
  }

  .transaction-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .transaction-item {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .tx-icon-wrapper {
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 12px;
  }

  .tx-info {
    flex: 1;
    min-width: 0;
  }

  .tx-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }

  .tx-type {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .tx-details {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .tx-address {
    font-size: 12px;
    font-family: var(--font-mono);
    color: var(--text-secondary);
  }

  .tx-hash-link {
    font-size: 12px;
    font-family: var(--font-mono);
    color: var(--accent);
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    text-align: left;
    transition: all 0.2s ease;
    text-decoration: underline;
    text-decoration-color: rgba(0, 212, 255, 0.3);
  }

  .tx-hash-link:hover {
    color: #00F0FF;
    text-decoration-color: #00F0FF;
    filter: drop-shadow(0 0 4px rgba(0, 240, 255, 0.5));
  }

  .tx-date {
    font-size: 11px;
    color: var(--text-tertiary);
  }

  .tx-amount {
    text-align: right;
    font-size: 16px;
    font-weight: 600;
  }

  .tx-amount-usd {
    font-size: 12px;
    color: var(--text-secondary);
    font-weight: 400;
    margin-top: 2px;
  }

  .empty-state {
    text-align: center;
    padding: 64px 24px;
  }

  .empty-icon-wrapper {
    margin-bottom: 16px;
  }

  .empty-icon {
    color: rgba(255, 215, 0, 0.5);
    filter: drop-shadow(0 0 8px rgba(255, 215, 0, 0.3));
  }

  .empty-text {
    font-size: 16px;
    color: var(--text-secondary);
  }

  /* Sync Status Indicator */
  .sync-status {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    margin-top: 12px;
    background: linear-gradient(135deg, rgba(0, 212, 255, 0.08), rgba(255, 215, 0, 0.08));
    border-radius: 8px;
    border: 1px solid rgba(0, 212, 255, 0.2);
  }

  .sync-status :global(.sync-spinner) {
    color: var(--accent);
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  .sync-text {
    font-size: 13px;
    font-weight: 500;
    color: var(--text-primary);
    background: linear-gradient(90deg, var(--accent), var(--gold));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }
</style>
