<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import Badge from '../components/Badge.svelte';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';
  import { mockAssets } from '../services/mockData';
  import { toastStore } from '../stores/toastStore';
  import { haptics } from '../utils/haptics';
  import { WalletStorageService } from '../utils/walletStorage';

  export let asset: any = null;
  export let onBack: () => void = () => {};
  
  // Block watch-only wallets
  onMount(() => {
    const activeWallet = WalletStorageService.getActiveWallet();
    if (activeWallet?.watchOnly) {
      toastStore.error('Watch-only wallets cannot swap assets');
      onBack();
    }
  });

  let fromAsset = asset || mockAssets[0];
  let toAsset = mockAssets[1];
  let fromAmount = '';
  let toAmount = '';
  let showFromSelect = false;
  let showToSelect = false;
  let exchangeRate = 0.00001156; // BTC/ITC rate
  let slippage = 0.5;
  let isSwapping = false;

  $: {
    if (fromAmount && parseFloat(fromAmount) > 0) {
      const amount = parseFloat(fromAmount);
      toAmount = (amount * exchangeRate).toFixed(8);
    } else {
      toAmount = '';
    }
  }

  $: estimatedFee = fromAmount ? (parseFloat(fromAmount) * 0.003).toFixed(8) : '0';
  $: totalAmount = fromAmount ? (parseFloat(fromAmount) - parseFloat(estimatedFee)).toFixed(8) : '0';

  function handleSwapAssets() {
    [fromAsset, toAsset] = [toAsset, fromAsset];
    exchangeRate = 1 / exchangeRate;
    fromAmount = '';
    toAmount = '';
  }

  function selectFromAsset(asset: any) {
    fromAsset = asset;
    showFromSelect = false;
    if (asset.symbol === toAsset.symbol) {
      toAsset = mockAssets.find(a => a.symbol !== asset.symbol) || mockAssets[0];
    }
  }

  function selectToAsset(asset: any) {
    toAsset = asset;
    showToSelect = false;
    if (asset.symbol === fromAsset.symbol) {
      fromAsset = mockAssets.find(a => a.symbol !== asset.symbol) || mockAssets[0];
    }
  }

  function handleMaxClick() {
    fromAmount = fromAsset.balance.toString();
  }

  async function handleSwap() {
    if (!fromAmount || parseFloat(fromAmount) <= 0) return;

    const swapFromAmount = fromAmount;
    const swapToAmount = toAmount;
    const swapFromSymbol = fromAsset.symbol;
    const swapToSymbol = toAsset.symbol;
    
    isSwapping = true;
    haptics.medium();
    
    try {
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      isSwapping = false;
      fromAmount = '';
      toAmount = '';
      
      haptics.success();
      toastStore.show(`Swapped ${swapFromAmount} ${swapFromSymbol} for ${swapToAmount} ${swapToSymbol}!`, 'success', 4000);
    } catch (error) {
      isSwapping = false;
      haptics.error();
      toastStore.show('Swap failed. Please try again.', 'error');
    }
  }

  function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  }
</script>

<div class="swap-screen" data-testid="screen-swap" in:fade={{ duration: 300 }}>
  <HoneycombBackground />
  <h1 class="title">Swap</h1>
  <p class="subtitle">Exchange cryptocurrencies instantly</p>

  <!-- From Asset -->
  <Card glass={true} padding="lg">
    <div class="swap-section">
      <div class="section-header">
        <span class="label">From</span>
        <span class="balance" data-testid="text-from-balance">
          Balance: {fromAsset.balance} {fromAsset.symbol}
        </span>
      </div>

      <div class="input-row">
        <button
          class="asset-selector"
          on:click={() => showFromSelect = !showFromSelect}
          data-testid="button-select-from"
        >
          <span class="asset-icon-large">{fromAsset.icon}</span>
          <div class="asset-details">
            <div class="asset-name">{fromAsset.name}</div>
            <div class="asset-symbol">{fromAsset.symbol}</div>
          </div>
          <span class="chevron">▼</span>
        </button>

        <div class="amount-input">
          <input
            type="number"
            bind:value={fromAmount}
            placeholder="0.00"
            class="input-field"
            data-testid="input-from-amount"
          />
          <button class="max-btn" on:click={handleMaxClick} data-testid="button-max">
            MAX
          </button>
        </div>
      </div>

      {#if fromAmount && parseFloat(fromAmount) > 0}
        <div class="usd-value" data-testid="text-from-usd">
          ≈ {formatCurrency(parseFloat(fromAmount) * fromAsset.price)}
        </div>
      {/if}
    </div>

    {#if showFromSelect}
      <div class="asset-dropdown" data-testid="dropdown-from-assets">
        {#each mockAssets as asset}
          <button
            class="asset-option {asset.symbol === fromAsset.symbol ? 'selected' : ''}"
            on:click={() => selectFromAsset(asset)}
            data-testid="option-from-{asset.symbol}"
          >
            <span class="option-icon">{asset.icon}</span>
            <div class="option-info">
              <div class="option-name">{asset.name}</div>
              <div class="option-balance">{asset.balance} {asset.symbol}</div>
            </div>
            {#if asset.symbol === fromAsset.symbol}
              <span class="check">✓</span>
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </Card>

  <!-- Swap Button -->
  <div class="swap-direction">
    <button class="swap-btn" on:click={handleSwapAssets} data-testid="button-swap-direction">
      ⇅
    </button>
  </div>

  <!-- To Asset -->
  <Card glass={true} padding="lg">
    <div class="swap-section">
      <div class="section-header">
        <span class="label">To</span>
        <span class="balance" data-testid="text-to-balance">
          Balance: {toAsset.balance} {toAsset.symbol}
        </span>
      </div>

      <div class="input-row">
        <button
          class="asset-selector"
          on:click={() => showToSelect = !showToSelect}
          data-testid="button-select-to"
        >
          <span class="asset-icon-large">{toAsset.icon}</span>
          <div class="asset-details">
            <div class="asset-name">{toAsset.name}</div>
            <div class="asset-symbol">{toAsset.symbol}</div>
          </div>
          <span class="chevron">▼</span>
        </button>

        <div class="amount-display">
          <div class="output-amount" data-testid="text-to-amount">
            {toAmount || '0.00'}
          </div>
        </div>
      </div>

      {#if toAmount && parseFloat(toAmount) > 0}
        <div class="usd-value" data-testid="text-to-usd">
          ≈ {formatCurrency(parseFloat(toAmount) * toAsset.price)}
        </div>
      {/if}
    </div>

    {#if showToSelect}
      <div class="asset-dropdown" data-testid="dropdown-to-assets">
        {#each mockAssets as asset}
          <button
            class="asset-option {asset.symbol === toAsset.symbol ? 'selected' : ''}"
            on:click={() => selectToAsset(asset)}
            data-testid="option-to-{asset.symbol}"
          >
            <span class="option-icon">{asset.icon}</span>
            <div class="option-info">
              <div class="option-name">{asset.name}</div>
              <div class="option-balance">{asset.balance} {asset.symbol}</div>
            </div>
            {#if asset.symbol === toAsset.symbol}
              <span class="check">✓</span>
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </Card>

  <!-- Swap Details -->
  {#if fromAmount && parseFloat(fromAmount) > 0}
    <Card glass={true} padding="md">
      <div class="swap-details">
        <div class="detail-row">
          <span class="detail-label">Exchange Rate</span>
          <span class="detail-value" data-testid="text-exchange-rate">
            1 {fromAsset.symbol} = {exchangeRate.toFixed(8)} {toAsset.symbol}
          </span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Network Fee</span>
          <span class="detail-value" data-testid="text-network-fee">
            {estimatedFee} {fromAsset.symbol}
          </span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Slippage Tolerance</span>
          <span class="detail-value">{slippage}%</span>
        </div>
        <div class="divider"></div>
        <div class="detail-row total">
          <span class="detail-label">You'll receive</span>
          <span class="detail-value" data-testid="text-receive-amount">
            {toAmount} {toAsset.symbol}
          </span>
        </div>
      </div>
    </Card>
  {/if}

  <!-- Swap Action -->
  <Button
    variant="primary"
    size="lg"
    fullWidth={true}
    disabled={!fromAmount || parseFloat(fromAmount) <= 0 || isSwapping}
    on:click={handleSwap}
    data-testid="button-execute-swap"
  >
    {isSwapping ? 'Swapping...' : 'Swap'}
  </Button>

  <!-- Info Banner -->
  <Card glass={true} padding="md">
    <div class="info-banner">
      <div class="info-icon">ℹ️</div>
      <div class="info-text">
        Swaps are executed through decentralized exchanges. Rates include a 0.3% protocol fee.
      </div>
    </div>
  </Card>
</div>

<style>
  .swap-screen {
    position: relative;
    padding: 24px;
    max-width: 480px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    background: #0A0A0F;
    overflow: hidden;
    min-height: 100vh;
    gap: 16px;
    padding-bottom: 100px;
  }

  .title {
    font-size: 32px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0;
  }

  .subtitle {
    font-size: 14px;
    color: var(--text-secondary);
    margin: -8px 0 8px 0;
  }

  .swap-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .label {
    font-size: 13px;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .balance {
    font-size: 12px;
    color: var(--text-tertiary);
  }

  .input-row {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .asset-selector {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    cursor: pointer;
    transition: all 0.2s ease;
    flex-shrink: 0;
  }

  .asset-selector:hover {
    background: rgba(255, 255, 255, 0.08);
    border-color: var(--accent);
  }

  .asset-icon-large {
    font-size: 32px;
  }

  .asset-details {
    text-align: left;
  }

  .asset-name {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .asset-symbol {
    font-size: 12px;
    color: var(--text-secondary);
  }

  .chevron {
    font-size: 12px;
    color: var(--text-tertiary);
    margin-left: 8px;
  }

  .amount-input {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 16px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
  }

  .input-field {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    color: var(--text-primary);
    font-size: 20px;
    font-weight: 600;
  }

  .input-field::placeholder {
    color: var(--text-tertiary);
  }

  .max-btn {
    padding: 6px 12px;
    background: var(--accent);
    border: none;
    border-radius: 6px;
    color: white;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .max-btn:hover {
    opacity: 0.8;
  }

  .amount-display {
    flex: 1;
    padding: 12px 16px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
  }

  .output-amount {
    font-size: 20px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .usd-value {
    font-size: 14px;
    color: var(--text-tertiary);
    text-align: right;
  }

  .asset-dropdown {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .asset-option {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.05);
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .asset-option:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .asset-option.selected {
    background: rgba(0, 240, 255, 0.1);
    border-color: var(--accent);
  }

  .option-icon {
    font-size: 24px;
  }

  .option-info {
    flex: 1;
    text-align: left;
  }

  .option-name {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .option-balance {
    font-size: 12px;
    color: var(--text-secondary);
  }

  .check {
    font-size: 16px;
    color: var(--accent);
  }

  .swap-direction {
    text-align: center;
    margin: -8px 0;
  }

  .swap-btn {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--background-secondary);
    border: 2px solid var(--accent);
    color: var(--accent);
    font-size: 24px;
    cursor: pointer;
    transition: all 0.2s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .swap-btn:hover {
    transform: rotate(180deg);
    background: var(--accent);
    color: white;
  }

  .swap-details {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .detail-row.total {
    font-weight: 600;
    color: var(--text-primary);
  }

  .detail-label {
    font-size: 13px;
    color: var(--text-secondary);
  }

  .detail-value {
    font-size: 13px;
    color: var(--text-primary);
    font-weight: 600;
  }

  .divider {
    height: 1px;
    background: rgba(255, 255, 255, 0.1);
  }

  .info-banner {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .info-icon {
    font-size: 20px;
  }

  .info-text {
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.5;
  }
</style>
