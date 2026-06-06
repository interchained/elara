<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fade, slide } from 'svelte/transition';
  import { haptics } from '../utils/haptics';
  import { WalletStorageService, type WalletData } from '../utils/walletStorage';
  import { priceCacheService } from '../services/priceCacheService';
  import { BalanceService } from '../services/balanceService';
  import { toastStore } from '../stores/toastStore';
  import { walletStore, activeWallet as activeWalletStore } from '../stores/walletStore';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';
  import Button from '../components/Button.svelte';
  import NewsCarousel from '../components/NewsCarousel.svelte';
  import { History, Settings, ArrowUpRight, ArrowDownLeft, RefreshCw, Compass, TrendingUp, TrendingDown, Bitcoin, Copy, Send, Download, Crown } from 'lucide-svelte';
  import { ExchangeRateService } from '../services/exchangeRates';
  import { DexTradeService } from '../services/dexTradeService';

  export let onNavigate: (screen: string) => void = () => {};
  export let onAssetClick: (asset: any) => void = () => {};

  let currency = localStorage.getItem('elara_currency') || 'USD';
  let allWallets: WalletData[] = [];
  let showWalletPicker = false;
  let exchangeRate = 1; // USD to selected currency
  let displayValue = 0;
  let targetValue = 0;
  let btcPrice = 96000;
  let btcChange24h = 0;
  let itcPrice = 0.155;
  let itcChange24h = 0;
  let portfolioChange24h = 0;
  let portfolioChangePercent = 0;
  let assets: any[] = [];
  let animating = false;
  let unsubscribePrices: (() => void) | null = null;
  let loadingBalances = true;
  let btcBalance = 0; // Real balance in BTC
  let itcBalance = 0; // Real balance in ITC
  
  // Premium subscription status
  let isPremium = false;
  
  // 🔄 Auto-refresh interval for balances
  let refreshInterval: number | null = null;

  // 🏪 Reactive wallet from centralized store
  let activeWallet: any = null;
  let currentWalletId: string | null = null;
  let unsubscribeWallet: (() => void) | null = null;

  function toRoman(n: number): string {
    const vals = [10,9,5,4,1];
    const syms = ['X','IX','V','IV','I'];
    let r = '';
    for (let i = 0; i < vals.length; i++) {
      while (n >= vals[i]) { r += syms[i]; n -= vals[i]; }
    }
    return r;
  }

  async function loadAllWallets() {
    allWallets = await WalletStorageService.getAllWallets();
  }

  async function pickWallet(walletId: string) {
    if (walletId === activeWallet?.id) { showWalletPicker = false; return; }
    haptics.medium();
    showWalletPicker = false;
    await WalletStorageService.setActiveWallet(walletId);
    await walletStore.refresh();
    await loadAllWallets();
    toastStore.success('Wallet switched ✅');
  }

  onMount(async () => {
    // Always lift privacy screen when dashboard loads (BackupWallet may leave it active)
    try {
      const { PrivacyScreen } = await import('@capacitor-community/privacy-screen');
      await PrivacyScreen.disable();
    } catch (_) {}

    // 🏪 Initialize centralized wallet store (single poll, no duplicates)
    await walletStore.init();
    await loadAllWallets();
    
    // 🏪 Subscribe to wallet changes from centralized store
    unsubscribeWallet = activeWalletStore.subscribe(async (wallet) => {
      const previousWalletId = currentWalletId;
      
      if (wallet) {
        activeWallet = wallet;
        currentWalletId = wallet.id;
        
        // 🔄 Wallet switch detected
        if (previousWalletId && previousWalletId !== currentWalletId) {
          console.log('🔄 [Dashboard] Wallet switch:', previousWalletId, '→', currentWalletId);
          
          btcBalance = 0;
          itcBalance = 0;
          loadingBalances = true;
          balanceRetryCount = 0;
        }
        
        // Load wallet data (prices + balances)
        await loadWalletData();
      } else {
        activeWallet = null;
        currentWalletId = null;
        loadingBalances = false;
      }
    });
    
    // 🚀 PROACTIVE INDEXER: Skip for watch-only wallets (no PIN/mnemonic)
    if (!activeWallet?.watchOnly) {
      try {
        const { ProactiveIndexerService } = await import('../services/proactiveIndexer');
        const { sessionStore } = await import('../stores/sessionStore');
        
        const pin = await sessionStore.getPin();
        if (pin) {
          console.log('🚀 PIN available - triggering proactive indexer sync');
          ProactiveIndexerService.triggerBackgroundSync();
        }
      } catch (error) {
        console.error('⚠️ Failed to trigger proactive indexer:', error);
      }
    } else {
      console.log('👁️ Watch-only wallet - skipping proactive indexer');
    }
  });

  async function loadWalletData() {
    if (!activeWallet) {
      console.log('⚠️ No active wallet');
      loadingBalances = false;
      return;
    }
    
    console.log('📱 Loading wallet data:', activeWallet.label, `(ID: ${currentWalletId})`);
    
    // Check premium status
    isPremium = await WalletStorageService.isPremiumActive();
    console.log('💎 Premium status:', isPremium);
    
    // ✅ Proactive indexer now handles sync in background (triggered on PIN unlock)
    
    // Fetch exchange rates if user selected non-USD currency
    if (currency !== 'USD') {
      try {
        const rates = await ExchangeRateService.getRates();
        exchangeRate = rates.rates[currency] || 1;
        console.log(`💱 Exchange rate: 1 USD = ${exchangeRate.toFixed(4)} ${currency}`);
      } catch (error) {
        console.error('Failed to fetch exchange rates:', error);
        exchangeRate = 1;
      }
    }

    // Ensure price cache is initialized
    await priceCacheService.ensureInitialized();

    // Get prices from centralized cache (guaranteed valid)
    const btcData = priceCacheService.getPriceData('BTC');
    const itcData = priceCacheService.getPriceData('ITC');

    btcPrice = btcData.price;
    btcChange24h = btcData.change24h;
    itcPrice = itcData.price;
    itcChange24h = itcData.change24h;

    console.log('₿ BTC price: $' + btcPrice.toFixed(2), '24h:', btcChange24h + '%', `(${btcData.source})`);
    console.log('📡 ITC price: $' + itcPrice.toFixed(4), '24h:', itcChange24h.toFixed(2) + '%', `(${itcData.source})`);

    // Fetch balances (always fresh)
    await fetchRealBalances(false);

    updateAssets();
    animateCountUp();

    // Subscribe to real-time price updates
    unsubscribePrices = priceCacheService.onPriceUpdate((symbol, data) => {
      console.log('💰 Price update:', symbol, '$' + data.price.toFixed(4), `(${data.source})`);

      if (symbol === 'BTC') {
        btcPrice = data.price;
        btcChange24h = data.change24h;
        updateAssets();
      } else if (symbol === 'ITC') {
        itcPrice = data.price;
        itcChange24h = data.change24h;
        updateAssets();
      }
    });
    
    // 🔄 Auto-refresh balances every 2 minutes
    refreshInterval = setInterval(() => {
      console.log('⏰ Auto-refreshing balances (2-minute interval)...');
      fetchRealBalances(false); // Silent refresh (no toast)
    }, 120000) as unknown as number; // 2 minutes
    
    console.log('✅ Auto-refresh enabled (every 2 minutes)');
  }

  onDestroy(() => {
    if (unsubscribePrices) {
      unsubscribePrices();
    }
    
    // 🏪 Unsubscribe from wallet store
    if (unsubscribeWallet) {
      unsubscribeWallet();
    }
    
    // 🏪 Destroy wallet store (stops polling)
    walletStore.destroy();
    
    // 🔄 Clean up auto-refresh interval
    if (refreshInterval !== null) {
      clearInterval(refreshInterval);
      console.log('🛑 Auto-refresh stopped');
    }
  });

  let balanceRetryCount = 0;
  const MAX_BALANCE_RETRIES = 3;

  async function fetchRealBalances(showToast = false) {
    if (!activeWallet) {
      console.log('⚠️ No active wallet, skipping balance fetch');
      loadingBalances = false;
      return;
    }

    try {
      loadingBalances = true;
      const balances = await BalanceService.getActiveWalletBalance();

      if (balances) {
        btcBalance = balances.btc.totalBTC;
        itcBalance = balances.itc.totalITC;
        console.log('✅ Real balances loaded:', { btcBalance, itcBalance });
        updateAssets();
        
        if (btcBalance === 0 && itcBalance === 0 && balanceRetryCount < MAX_BALANCE_RETRIES) {
          balanceRetryCount++;
          console.log(`🔄 Both balances are $0, auto-retrying in 3s (attempt ${balanceRetryCount}/${MAX_BALANCE_RETRIES})...`);
          setTimeout(() => fetchRealBalances(false), 3000);
        } else if (btcBalance > 0 || itcBalance > 0) {
          balanceRetryCount = 0;
        }
        
        if (showToast) {
          toastStore.success('Balance updated');
        }
      }
    } catch (error) {
      console.error('❌ Failed to fetch balances:', error);
      if (showToast) {
        toastStore.error('Failed to refresh balance');
      }
    } finally {
      loadingBalances = false;
    }
  }

  function updateAssets() {
    // Build assets array with real balances
    // Only include coins that have addresses in the active wallet
    assets = [];

    // Add BTC if wallet has BTC address
    if (activeWallet?.btc?.address) {
      assets.push({
        id: 'btc',
        symbol: 'BTC',
        name: 'Bitcoin',
        balance: btcBalance,
        price: btcPrice,
        balanceUSD: btcBalance * btcPrice,
        change24h: btcChange24h,
        icon: '₿',
        color: '#F7931A'
      });
    }

    // Add ITC if wallet has ITC address
    if (activeWallet?.itc?.address) {
      assets.push({
        id: 'itc',
        symbol: 'ITC',
        name: 'Interchained',
        balance: itcBalance,
        price: itcPrice,
        balanceUSD: itcBalance * itcPrice,
        change24h: itcChange24h,
        icon: '⛓️',
        color: '#00D4FF'
      });
    }

    // Calculate current portfolio value
    targetValue = assets.reduce((sum, asset) => sum + asset.balanceUSD, 0);
    
    console.log('📊 Portfolio calculated:', {
      btcBalance,
      itcBalance,
      btcPrice,
      itcPrice,
      totalValue: targetValue.toFixed(2)
    });

    // Calculate 24h ago portfolio value and change
    let portfolioValue24hAgo = 0;

    assets.forEach(asset => {
      if (asset.change24h !== undefined && asset.change24h !== 0) {
        // Calculate the price 24h ago: currentPrice / (1 + change24h/100)
        const price24hAgo = asset.price / (1 + (asset.change24h / 100));
        const value24hAgo = asset.balance * price24hAgo;
        portfolioValue24hAgo += value24hAgo;
      } else {
        // If no change data, use current value
        portfolioValue24hAgo += asset.balanceUSD;
      }
    });

    // Calculate actual portfolio change
    portfolioChange24h = targetValue - portfolioValue24hAgo;
    portfolioChangePercent = portfolioValue24hAgo > 0 
      ? ((targetValue - portfolioValue24hAgo) / portfolioValue24hAgo) * 100 
      : 0;

    console.log('📊 Portfolio tracking:', {
      current: targetValue.toFixed(2),
      yesterday: portfolioValue24hAgo.toFixed(2),
      change: portfolioChange24h.toFixed(2),
      changePercent: portfolioChangePercent.toFixed(2) + '%'
    });
  }

  // Reactive: Update displayValue when targetValue changes (fixes $0.00 portfolio bug)
  $: if (targetValue > 0 && displayValue === 0) {
    console.log('🔄 Portfolio value became available, animating to $' + targetValue.toFixed(2));
    animateCountUp();
  }

  // Reactive: Keep displayValue in sync with targetValue (for real-time updates)
  $: if (targetValue > 0 && !animating) {
    displayValue = targetValue;
  }

  function animateCountUp() {
    animating = true;
    const duration = 1500;
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easeOutCubic = 1 - Math.pow(1 - progress, 3);
      displayValue = targetValue * easeOutCubic;

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        animating = false;
      }
    };

    requestAnimationFrame(animate);
  }

  function formatCurrency(value: number): string {
    // Convert USD to selected currency
    const convertedValue = value * exchangeRate;

    // Use custom formatting from ExchangeRateService
    return ExchangeRateService.formatCurrency(convertedValue, currency);
  }

  function formatChange(value: number): string {
    const sign = value >= 0 ? '+' : '';
    const convertedValue = value * exchangeRate;
    return `${sign}${ExchangeRateService.formatCurrency(convertedValue, currency)}`;
  }

  function formatPercent(value: number): string {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
  }

  function formatCryptoBalance(balance: number): string {
    // Bitcoin math: always 8 decimal precision maximum
    return balance.toFixed(8).replace(/\.?0+$/, '');
  }

  function formatCryptoPrice(price: number, symbol: string): string {
    // BTC: 2 decimals, ITC: 4 decimals
    const decimals = symbol === 'BTC' ? 2 : 4;
    const convertedPrice = price * exchangeRate;

    // Format with currency symbol from ExchangeRateService
    return ExchangeRateService.formatCurrency(convertedPrice, currency, decimals);
  }

  function formatAddress(address: string): string {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  async function copyAddress(address: string, coinName: string) {
    try {
      await navigator.clipboard.writeText(address);
      haptics.medium();
      toastStore.success(`${coinName} address copied!`);
    } catch (error) {
      console.error('Failed to copy:', error);
      toastStore.error('Failed to copy address');
    }
  }
</script>

<div class="dashboard-pro" data-testid="screen-dashboard" in:fade={{ duration: 300 }}>
  <HoneycombBackground />

  <div class="dashboard-content">
    <!-- Header Section -->
    <div class="header-section">
      <div class="header-top">
        <div class="wallet-info">
          <img src="/assets/elara-logo-v2.png" alt="Elara Wallet" class="elara-logo" />
          <div class="wallet-label-row">
            <div class="wallet-label">{activeWallet?.label || 'My Wallet'}</div>
            {#if isPremium}
              <div class="premium-badge" data-testid="badge-premium">
                <Crown size={14} strokeWidth={2.5} />
                <span>PREMIUM</span>
              </div>
            {/if}
          </div>
          <div class="wallet-type">Multi-Chain Portfolio</div>
        </div>
        <div class="header-actions">
          <button 
            class="icon-btn refresh-btn" 
            class:refreshing={loadingBalances}
            on:click={() => { haptics.light(); fetchRealBalances(true); }} 
            data-testid="button-refresh"
            disabled={loadingBalances}
          >
            <div class:spinning={loadingBalances}>
              <RefreshCw size={22} strokeWidth={2.5} />
            </div>
          </button>
          <button class="icon-btn history-btn" on:click={() => { haptics.light(); onNavigate('history'); }} data-testid="button-history">
            <History size={22} strokeWidth={2.5} />
          </button>
          <button class="icon-btn settings-btn" on:click={() => { haptics.light(); onNavigate('settings'); }} data-testid="button-settings">
            <Settings size={22} strokeWidth={2.5} />
          </button>
        </div>
      </div>

      <!-- Wallet Switcher Pill -->
      <div class="wallet-switcher-wrap">
        <button
          class="wallet-pill"
          on:click={() => { haptics.light(); showWalletPicker = !showWalletPicker; }}
          data-testid="button-wallet-switcher"
        >
          <span class="pill-roman">{toRoman((allWallets.findIndex(w => w.id === activeWallet?.id) + 1) || 1)}</span>
          <span class="pill-name">{activeWallet?.label || 'My Wallet'}</span>
          {#if allWallets.length > 1}
            <span class="pill-count">{allWallets.length} wallets</span>
          {/if}
          <span class="pill-chevron">{showWalletPicker ? '▲' : '▼'}</span>
        </button>

        {#if showWalletPicker && allWallets.length > 1}
          <div class="picker-dropdown" transition:slide={{ duration: 200 }}>
            {#each allWallets as w, i (w.id)}
              {@const isActive = w.id === activeWallet?.id}
              <button
                class="picker-row {isActive ? 'picker-row-active' : ''}"
                on:click={() => pickWallet(w.id)}
                data-testid="button-pick-wallet-{w.id}"
              >
                <span class="picker-roman {isActive ? 'roman-active' : ''}">{toRoman(i + 1)}</span>
                <span class="picker-name">{w.label}</span>
                <span class="picker-addr">{w.btc?.address?.slice(0,10) || ''}…</span>
                {#if isActive}<span class="picker-active-dot">●</span>{/if}
              </button>
            {/each}
            <button class="picker-manage" on:click={() => { showWalletPicker = false; haptics.light(); onNavigate('wallet-manager'); }} data-testid="button-manage-wallets">
              ⚙ Manage Wallets
            </button>
          </div>
        {/if}
      </div>

      <!-- Portfolio Value Card -->
      <div class="portfolio-card">
        <div class="portfolio-header">
          <div class="label">Total Portfolio Value</div>
          <div class="badge-live">
            <span class="pulse-dot"></span>
            LIVE
          </div>
        </div>

        <div class="portfolio-value-section">
          <h1 class="portfolio-value" data-testid="text-portfolio-total">
            {formatCurrency(displayValue)}
          </h1>
          <div class="portfolio-change {portfolioChangePercent >= 0 ? 'positive' : 'negative'}" data-testid="text-portfolio-change">
            <span class="change-value">{formatChange(portfolioChange24h)}</span>
            <span class="change-separator">•</span>
            <span class="change-percent">{formatPercent(portfolioChangePercent)}</span>
            <span class="change-arrow-icon">
              <svelte:component this={portfolioChangePercent >= 0 ? TrendingUp : TrendingDown} size={20} strokeWidth={2.5} />
            </span>
          </div>
        </div>

        <!-- Performance Stats - Commented out until APIs provide accurate data
        <div class="performance-stats">
          <div class="stat-item">
            <div class="stat-label">24h Volume</div>
            <div class="stat-value">$2.4M</div>
          </div>
          <div class="stat-divider"></div>
          <div class="stat-item">
            <div class="stat-label">Market Cap</div>
            <div class="stat-value">$89.2B</div>
          </div>
          <div class="stat-divider"></div>
          <div class="stat-item">
            <div class="stat-label">Holdings</div>
            <div class="stat-value">{assets.length}</div>
          </div>
        </div>
        -->

        <!-- Crypto Wisdom Banner -->
        <div class="crypto-wisdom">
          <div class="wisdom-text">
            "Not your keys, not your crypto. Your keys, your empire."
          </div>
          <div class="wisdom-subtext">
            Trade smart • HODL strong • Stack sats
          </div>
        </div>
      </div>
    </div>

    <!-- Quick Actions -->
    <div class="quick-actions">
      {#if !activeWallet?.watchOnly}
        <button
          class="action-btn send-btn"
          on:click={() => { haptics.medium(); onNavigate('send'); }}
          data-testid="button-send"
        >
          <div class="action-hex"></div>
          <div class="action-body">
            <div class="action-icon"><ArrowUpRight size={26} strokeWidth={2.5} /></div>
            <div class="action-label">Send</div>
          </div>
          <div class="action-shimmer"></div>
        </button>
      {/if}

      <button
        class="action-btn receive-btn"
        on:click={() => { haptics.medium(); onNavigate('receive'); }}
        data-testid="button-receive"
      >
        <div class="action-hex"></div>
        <div class="action-body">
          <div class="action-icon"><ArrowDownLeft size={26} strokeWidth={2.5} /></div>
          <div class="action-label">Receive</div>
        </div>
        <div class="action-shimmer"></div>
      </button>

      <button
        class="action-btn dapp-btn"
        on:click={() => { haptics.medium(); onNavigate('dapp'); }}
        data-testid="button-dapp"
      >
        <div class="action-hex"></div>
        <div class="action-body">
          <div class="action-icon"><Compass size={26} strokeWidth={2.5} /></div>
          <div class="action-label">DApps</div>
        </div>
        <div class="action-shimmer"></div>
      </button>
    </div>

    <!-- Wallet Addresses Section -->
    {#if activeWallet && (activeWallet.btc?.address || activeWallet.itc?.address)}
      <div class="addresses-section">
        <h2 class="section-title">Active Addresses</h2>
        <div class="address-cards">
          {#if activeWallet.btc?.address}
            <button 
              class="address-card clickable"
              on:click={() => copyAddress(activeWallet.btc.address, 'Bitcoin')}
              data-testid="button-copy-btc"
            >
              <div class="address-header">
                <div class="address-icon-wrapper btc-glow">
                  <Bitcoin size={24} strokeWidth={2.5} class="address-icon" />
                </div>
                <div class="address-info">
                  <div class="address-name">Bitcoin</div>
                  <div class="address-network">Mainnet</div>
                </div>
                <div class="copy-icon">
                  <Copy size={18} strokeWidth={2.5} />
                </div>
              </div>
              <div class="address-value" data-testid="text-btc-address">
                {formatAddress(activeWallet.btc.address)}
              </div>
            </button>
          {/if}
          {#if activeWallet.itc?.address}
            <button 
              class="address-card clickable"
              on:click={() => copyAddress(activeWallet.itc.address, 'Interchained')}
              data-testid="button-copy-itc"
            >
              <div class="address-header">
                <div class="address-icon-wrapper itc-glow">
                  <img src="/assets/itc-icon.png" alt="ITC" class="address-icon-img" />
                </div>
                <div class="address-info">
                  <div class="address-name">Interchained</div>
                  <div class="address-network">Mainnet</div>
                </div>
                <div class="copy-icon">
                  <Copy size={18} strokeWidth={2.5} />
                </div>
              </div>
              <div class="address-value" data-testid="text-itc-address">
                {formatAddress(activeWallet.itc.address)}
              </div>
            </button>
          {/if}
        </div>
      </div>
    {/if}

    <!-- Assets Section -->
    <div class="assets-section">
      <div class="section-header">
        <h2 class="section-title">Assets</h2>
        <div class="asset-count">{assets.length} assets</div>
      </div>

      <div class="asset-list">
        {#each assets as asset, index}
          <div 
            class="asset-card"
            on:click={() => { haptics.light(); onAssetClick(asset); }}
            data-testid="card-asset-{asset.symbol}"
            style="animation-delay: {index * 0.1}s;"
          >
            <div class="asset-left">
              <div class="asset-icon-wrapper {asset.symbol.toLowerCase()}">
                {#if asset.symbol === 'ITC'}
                  <img src="/assets/itc-icon.png" alt="ITC" class="asset-icon-img" />
                {:else}
                  <span class="asset-icon">{asset.icon}</span>
                {/if}
              </div>
              <div class="asset-info">
                <div class="asset-name">{asset.name}</div>
                <div class="asset-amount">{formatCryptoBalance(asset.balance)} {asset.symbol}</div>
              </div>
            </div>

            <div class="asset-right">
              <div class="asset-value" data-testid="text-asset-value-{asset.symbol}">
                {formatCurrency(asset.balanceUSD)}
              </div>
              <div class="asset-change {asset.change24h >= 0 ? 'positive' : 'negative'}">
                {formatPercent(asset.change24h)}
                <span class="change-icon-wrapper">
                  <svelte:component this={asset.change24h >= 0 ? TrendingUp : TrendingDown} size={16} strokeWidth={2.5} class="change-icon" />
                </span>
              </div>
            </div>


            <div class="asset-arrow">›</div>
          </div>
        {/each}
      </div>
    </div>


    <!-- Market Info Section -->
    <div class="market-section">
      <h2 class="section-title">Market Overview</h2>
      <div class="market-cards">
        <div class="market-card">
          <div class="market-label">Bitcoin</div>
          <div class="market-value" data-testid="text-btc-price">{formatCryptoPrice(btcPrice, 'BTC')}</div>
          <div class="market-change {btcChange24h >= 0 ? 'positive' : 'negative'}" data-testid="text-btc-change">
            {formatPercent(btcChange24h)}
          </div>
        </div>
        <div class="market-card">
          <div class="market-label">Interchained</div>
          <div class="market-value" data-testid="text-itc-price">{formatCryptoPrice(itcPrice, 'ITC')}</div>
          <div class="market-change {itcChange24h >= 0 ? 'positive' : 'negative'}" data-testid="text-itc-change">
            {formatPercent(itcChange24h)}
          </div>
        </div>
      </div>
    </div>

    <!-- iNEWS Feed -->
    <NewsCarousel />

    <!-- Security Badge -->
    <div class="security-footer">
      <div class="security-badge">
        <span class="security-icon">🔒</span>
        <span class="security-text">Encrypted • secp256k1</span>
      </div>
    </div>
  </div>
</div>

<style>
  .dashboard-pro {
    min-height: 100vh;
    background: var(--background-primary);
    position: relative;
    overflow: hidden;
  }

  .dashboard-content {
    position: relative;
    padding: 20px 20px 100px;
    z-index: 1;
  }

  /* Header Section */
  .header-section {
    margin-bottom: 24px;
  }

  .header-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 20px;
  }

  .wallet-info {
    flex: 1;
  }

  .elara-logo {
    width: 64px;
    height: 64px;
    object-fit: contain;
    margin-bottom: 12px;
    border-radius: 16px;
    filter: drop-shadow(0 0 16px rgba(255, 215, 0, 0.4));
  }

  .wallet-label-row {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 4px;
  }

  .wallet-label {
    font-size: 24px;
    font-weight: 800;
    color: var(--text-primary);
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .premium-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.2), rgba(255, 165, 0, 0.15));
    border: 1.5px solid rgba(255, 215, 0, 0.4);
    border-radius: 20px;
    color: #FFD700;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    box-shadow: 
      0 0 15px rgba(255, 215, 0, 0.2),
      inset 0 1px 1px rgba(255, 255, 255, 0.1);
    animation: premiumPulse 3s ease-in-out infinite;
  }

  @keyframes premiumPulse {
    0%, 100% {
      box-shadow: 
        0 0 15px rgba(255, 215, 0, 0.2),
        inset 0 1px 1px rgba(255, 255, 255, 0.1);
    }
    50% {
      box-shadow: 
        0 0 25px rgba(255, 215, 0, 0.4),
        inset 0 1px 1px rgba(255, 255, 255, 0.2);
    }
  }

  .wallet-type {
    font-size: 12px;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 1px;
    font-weight: 600;
  }

  .header-actions {
    display: flex;
    gap: 8px;
  }

  .icon-btn {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    position: relative;
  }

  .icon-btn:hover {
    transform: translateY(-2px);
    background: rgba(255, 255, 255, 0.08);
  }

  .icon-btn.history-btn {
    background: linear-gradient(135deg, rgba(255, 107, 157, 0.15), rgba(255, 255, 255, 0.05));
    border-color: rgba(255, 107, 157, 0.3);
    color: #FF6B9D;
  }

  .icon-btn.history-btn:hover {
    box-shadow: 
      0 0 20px rgba(255, 107, 157, 0.4),
      0 0 40px rgba(255, 107, 157, 0.2),
      0 4px 12px rgba(0, 0, 0, 0.3);
    border-color: #FF6B9D;
  }

  .icon-btn.history-btn :global(svg) {
    filter: drop-shadow(0 0 6px rgba(255, 107, 157, 0.6));
  }

  .icon-btn.settings-btn {
    background: linear-gradient(135deg, rgba(107, 58, 255, 0.15), rgba(255, 255, 255, 0.05));
    border-color: rgba(107, 58, 255, 0.3);
    color: #6B3AFF;
  }

  .icon-btn.settings-btn:hover {
    box-shadow: 
      0 0 20px rgba(107, 58, 255, 0.4),
      0 0 40px rgba(107, 58, 255, 0.2),
      0 4px 12px rgba(0, 0, 0, 0.3);
    border-color: #6B3AFF;
  }

  .icon-btn.settings-btn :global(svg) {
    filter: drop-shadow(0 0 6px rgba(107, 58, 255, 0.6));
  }

  .icon-btn.refresh-btn {
    background: linear-gradient(135deg, rgba(0, 212, 255, 0.15), rgba(255, 215, 0, 0.1));
    border-color: rgba(0, 212, 255, 0.3);
    color: #00D4FF;
  }

  .icon-btn.refresh-btn:hover {
    box-shadow: 
      0 0 20px rgba(0, 212, 255, 0.4),
      0 0 40px rgba(0, 212, 255, 0.2),
      0 4px 12px rgba(0, 0, 0, 0.3);
    border-color: #00D4FF;
  }

  .icon-btn.refresh-btn :global(svg) {
    filter: drop-shadow(0 0 6px rgba(0, 212, 255, 0.6));
  }

  .icon-btn.refresh-btn.refreshing {
    background: linear-gradient(135deg, rgba(0, 212, 255, 0.25), rgba(255, 215, 0, 0.15));
    border-color: #00D4FF;
    box-shadow: 
      0 0 30px rgba(0, 212, 255, 0.5),
      0 0 60px rgba(0, 212, 255, 0.3);
  }

  .spinning {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  .icon-btn:hover {
    background: rgba(255, 215, 0, 0.2);
    border-color: rgba(255, 215, 0, 0.4);
    transform: translateY(-2px);
  }

  /* Portfolio Card */
  .portfolio-card {
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.1), rgba(255, 165, 0, 0.05));
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 24px;
    padding: 24px;
    box-shadow: 
      0 8px 32px rgba(0, 0, 0, 0.3),
      inset 0 1px 0 rgba(255, 215, 0, 0.2);
    backdrop-filter: blur(20px);
  }

  .portfolio-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }

  .label {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.6);
    text-transform: uppercase;
    letter-spacing: 1.5px;
    font-weight: 700;
  }

  .badge-live {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    font-weight: 700;
    color: #00FF88;
    background: rgba(0, 255, 136, 0.1);
    border: 1px solid rgba(0, 255, 136, 0.3);
    padding: 4px 10px;
    border-radius: 12px;
    letter-spacing: 1px;
  }

  .pulse-dot {
    width: 6px;
    height: 6px;
    background: #00FF88;
    border-radius: 50%;
    animation: pulse 2s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(1.3); }
  }

  .portfolio-value-section {
    margin-bottom: 20px;
  }

  .portfolio-value {
    font-size: 48px;
    font-weight: 900;
    margin: 0 0 12px 0;
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    letter-spacing: -2px;
    line-height: 1;
  }

  .portfolio-change {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    font-weight: 700;
  }

  .portfolio-change.positive {
    color: #00FF88;
  }

  .portfolio-change.negative {
    color: #FF4466;
  }

  .change-separator {
    opacity: 0.3;
  }

  .change-arrow-icon {
    display: inline-flex;
    align-items: center;
    margin-left: 4px;
  }

  .change-arrow-icon :global(svg) {
    filter: drop-shadow(0 0 4px currentColor);
  }

  /* Crypto Wisdom Banner */
  .crypto-wisdom {
    padding-top: 20px;
    border-top: 1px solid rgba(255, 215, 0, 0.2);
    text-align: center;
  }

  .wisdom-text {
    font-size: 16px;
    font-weight: 600;
    background: linear-gradient(135deg, #FFD700 0%, #FFA500 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    margin-bottom: 8px;
    line-height: 1.4;
    font-style: italic;
  }

  .wisdom-subtext {
    font-size: 12px;
    color: rgba(255, 215, 0, 0.6);
    font-weight: 500;
    letter-spacing: 0.5px;
  }

  /* Performance Stats (Commented out) */
  .performance-stats {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 20px;
    border-top: 1px solid rgba(255, 215, 0, 0.2);
  }

  .stat-item {
    flex: 1;
    text-align: center;
  }

  .stat-label {
    font-size: 10px;
    color: rgba(255, 255, 255, 0.5);
    margin-bottom: 6px;
    text-transform: uppercase;
    letter-spacing: 1px;
    font-weight: 600;
  }

  .stat-value {
    font-size: 14px;
    font-weight: 700;
    color: #FFD700;
  }

  .stat-divider {
    width: 1px;
    height: 32px;
    background: rgba(255, 215, 0, 0.2);
  }

  /* ══════════════════════════════
     QUICK ACTIONS — premium tiles
  ══════════════════════════════ */
  .quick-actions {
    display: flex;
    gap: 10px;
    padding: 20px 16px;
    margin: 0 0 24px 0;
  }

  .action-btn {
    flex: 1;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 82px;
    border-radius: 20px;
    border: none;
    cursor: pointer;
    overflow: hidden;
    isolation: isolate;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    transition: transform 0.18s cubic-bezier(0.25,0.46,0.45,0.94),
                box-shadow 0.25s ease,
                filter 0.25s ease;
  }
  .action-btn:active {
    transform: scale(0.92);
    filter: brightness(1.12);
  }

  .action-body {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .action-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    transition: filter 0.3s ease;
  }

  .action-label {
    font-weight: 800;
    font-size: 11px;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    line-height: 1;
  }

  /* Honeycomb dot hex overlay */
  .action-hex {
    position: absolute;
    inset: 0;
    z-index: 1;
    background-image:
      radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px);
    background-size: 12px 12px;
    pointer-events: none;
  }

  /* Diagonal shimmer sweep */
  .action-shimmer {
    position: absolute;
    top: -60%;
    left: -60%;
    width: 220%;
    height: 220%;
    background: linear-gradient(
      48deg,
      transparent 38%,
      rgba(255,255,255,0.09) 50%,
      transparent 62%
    );
    animation: action-shim 5s ease-in-out infinite;
    pointer-events: none;
    z-index: 3;
  }
  @keyframes action-shim {
    0%,100% { transform: translateX(-30%) translateY(-30%); }
    50%      { transform: translateX(30%)  translateY(30%);  }
  }

  /* ── SEND — Electric Blue ── */
  .send-btn {
    background:
      radial-gradient(ellipse at 60% 30%, rgba(0,180,255,0.22) 0%, transparent 65%),
      linear-gradient(160deg, #0A1628 0%, #091825 40%, #060F1C 100%);
    border: 1.5px solid rgba(0,170,255,0.40);
    color: #00AAFF;
    box-shadow:
      0 0 16px rgba(0,150,255,0.20),
      0 4px 20px rgba(0,0,0,0.55),
      inset 0 1px 0 rgba(0,200,255,0.12);
  }
  .send-btn .action-icon {
    color: #00C8FF;
    filter:
      drop-shadow(0 0 8px rgba(0,200,255,0.85))
      drop-shadow(0 0 18px rgba(0,140,255,0.5));
  }
  .send-btn .action-label { color: rgba(0,195,255,0.92); }
  .send-btn:active {
    box-shadow:
      0 0 28px rgba(0,180,255,0.45),
      0 2px 10px rgba(0,0,0,0.6),
      inset 0 2px 8px rgba(0,0,0,0.35);
  }

  /* ── RECEIVE — Brilliant Green ── */
  .receive-btn {
    background:
      radial-gradient(ellipse at 40% 30%, rgba(0,255,136,0.18) 0%, transparent 65%),
      linear-gradient(160deg, #081A10 0%, #071510 40%, #040C08 100%);
    border: 1.5px solid rgba(0,220,100,0.38);
    color: #00FF88;
    box-shadow:
      0 0 16px rgba(0,210,100,0.20),
      0 4px 20px rgba(0,0,0,0.55),
      inset 0 1px 0 rgba(0,255,130,0.10);
  }
  .receive-btn .action-icon {
    color: #00FF88;
    filter:
      drop-shadow(0 0 8px rgba(0,255,136,0.85))
      drop-shadow(0 0 18px rgba(0,200,80,0.5));
  }
  .receive-btn .action-label { color: rgba(0,240,130,0.92); }
  .receive-btn:active {
    box-shadow:
      0 0 28px rgba(0,255,120,0.42),
      0 2px 10px rgba(0,0,0,0.6),
      inset 0 2px 8px rgba(0,0,0,0.35);
  }

  /* ── DAPPS — Elara Gold ── */
  .dapp-btn {
    background:
      radial-gradient(ellipse at 50% 30%, rgba(255,215,0,0.16) 0%, transparent 65%),
      linear-gradient(160deg, #1A1400 0%, #120F00 40%, #0A0800 100%);
    border: 1.5px solid rgba(255,215,0,0.35);
    color: #FFD700;
    box-shadow:
      0 0 16px rgba(255,200,0,0.18),
      0 4px 20px rgba(0,0,0,0.55),
      inset 0 1px 0 rgba(255,220,0,0.10);
  }
  .dapp-btn .action-icon {
    color: #FFD700;
    filter:
      drop-shadow(0 0 8px rgba(255,210,0,0.85))
      drop-shadow(0 0 18px rgba(255,165,0,0.5));
  }
  .dapp-btn .action-label { color: rgba(255,210,0,0.92); }
  .dapp-btn:active {
    box-shadow:
      0 0 28px rgba(255,215,0,0.40),
      0 2px 10px rgba(0,0,0,0.6),
      inset 0 2px 8px rgba(0,0,0,0.35);
  }

  /* Addresses Section */
  .addresses-section {
    margin: 32px 0;
  }

  .section-title {
    font-size: 18px;
    font-weight: 800;
    color: var(--text-primary);
    margin: 0 0 16px 0;
  }

  .address-cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .address-card {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    padding: 16px;
    width: 100%;
    text-align: left;
  }

  .address-card.clickable {
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  }

  .address-card.clickable:hover {
    background: rgba(0, 0, 0, 0.6);
    border-color: rgba(255, 215, 0, 0.4);
    transform: translateY(-2px);
    box-shadow: 
      0 0 20px rgba(255, 215, 0, 0.2),
      0 4px 12px rgba(0, 0, 0, 0.3);
  }

  .address-card.clickable:active {
    transform: translateY(0);
  }

  .address-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
    position: relative;
  }

  .copy-icon {
    margin-left: auto;
    color: rgba(255, 215, 0, 0.6);
    transition: all 0.3s ease;
    display: flex;
    align-items: center;
  }

  .address-card.clickable:hover .copy-icon {
    color: #FFD700;
    filter: drop-shadow(0 0 6px rgba(255, 215, 0, 0.6));
  }

  .address-icon-wrapper {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .address-icon {
    transition: all 0.3s ease;
  }

  .address-icon-img {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    object-fit: cover;
    filter: drop-shadow(0 0 6px rgba(255, 215, 0, 0.55));
  }

  .asset-icon-img {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    object-fit: cover;
    filter: drop-shadow(0 0 6px rgba(255, 215, 0, 0.55));
  }

  .btc-glow {
    background: rgba(247, 147, 26, 0.15);
    border: 1px solid rgba(247, 147, 26, 0.3);
  }

  .btc-glow :global(.address-icon) {
    color: #F7931A;
    filter: drop-shadow(0 0 6px rgba(247, 147, 26, 0.8));
  }

  .itc-glow {
    background: rgba(0, 212, 255, 0.15);
    border: 1px solid rgba(0, 212, 255, 0.3);
  }

  .itc-glow :global(.address-icon) {
    color: #00D4FF;
    filter: drop-shadow(0 0 6px rgba(0, 212, 255, 0.8));
  }

  .address-icon.itc {
    background: rgba(0, 240, 255, 0.15);
    border: 1px solid rgba(0, 240, 255, 0.3);
  }

  .address-info {
    flex: 1;
  }

  .address-name {
    font-size: 12px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 2px;
  }

  .address-network {
    font-size: 10px;
    color: var(--text-secondary);
  }

  .address-value {
    font-size: 10px;
    font-family: 'Courier New', monospace;
    color: rgba(255, 255, 255, 0.6);
    word-break: break-all;
  }

  /* Assets Section */
  .assets-section {
    margin: 32px 0;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }

  .asset-count {
    font-size: 12px;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .asset-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .asset-card {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    cursor: pointer;
    transition: all 0.3s ease;
    animation: slideIn 0.5s ease backwards;
  }

  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .asset-card:hover {
    background: rgba(255, 215, 0, 0.05);
    border-color: rgba(255, 215, 0, 0.4);
    transform: translateY(-4px);
    box-shadow: 0 12px 32px rgba(255, 215, 0, 0.2);
  }

  .asset-left {
    display: flex;
    align-items: center;
    gap: 14px;
    flex: 1;
  }

  .asset-icon-wrapper {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
  }

  .asset-icon-wrapper.btc {
    background: linear-gradient(135deg, rgba(247, 147, 26, 0.2), rgba(247, 147, 26, 0.1));
    border: 1px solid rgba(247, 147, 26, 0.3);
  }

  .asset-icon-wrapper.itc {
    background: rgba(10, 14, 26, 0.6);
    border: 1px solid rgba(255, 215, 0, 0.25);
  }

  .asset-info {
    flex: 1;
  }

  .asset-name {
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 4px;
  }

  .asset-amount {
    font-size: 12px;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .asset-right {
    text-align: right;
    margin-right: 12px;
  }

  .asset-value {
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 4px;
  }

  .asset-change {
    font-size: 12px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 4px;
    justify-content: flex-end;
  }

  .asset-change.positive {
    color: #00FF88;
  }

  .asset-change.negative {
    color: #FF4466;
  }

  .change-icon-wrapper {
    display: inline-flex;
    align-items: center;
    margin-left: 4px;
  }

  .change-icon {
    filter: drop-shadow(0 0 4px currentColor);
  }

  .asset-arrow {
    font-size: 24px;
    color: rgba(255, 255, 255, 0.3);
  }

  /* Staking Promotion Banner */
  .staking-promo {
    margin: 20px 0;
    padding: 16px 20px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.15), rgba(255, 165, 0, 0.1));
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 16px;
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    transition: all 0.3s ease;
    box-shadow: 0 4px 16px rgba(255, 215, 0, 0.1);
  }

  .staking-promo:hover {
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.2), rgba(255, 165, 0, 0.15));
    border-color: rgba(255, 215, 0, 0.5);
    box-shadow: 0 6px 20px rgba(255, 215, 0, 0.2);
    transform: translateY(-2px);
  }

  .promo-icon-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.2), rgba(255, 165, 0, 0.1));
    border-radius: 12px;
    flex-shrink: 0;
  }

  .promo-icon {
    color: #FFD700;
    filter: drop-shadow(0 0 8px rgba(255, 215, 0, 0.6));
  }

  .promo-content {
    flex: 1;
  }

  .promo-text {
    font-size: 14px;
    font-weight: 700;
    color: #FFD700;
    text-shadow: 0 0 10px rgba(255, 215, 0, 0.3);
  }

  .promo-arrow {
    font-size: 20px;
    color: rgba(255, 215, 0, 0.6);
    font-weight: 700;
  }

  .badge-price {
    opacity: 0.8;
  }

  /* Market Section */
  .market-section {
    margin: 32px 0;
  }

  .market-cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .market-card {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    padding: 16px;
  }

  .market-label {
    font-size: 11px;
    color: var(--text-secondary);
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 1px;
    font-weight: 600;
  }

  .market-value {
    font-size: 18px;
    font-weight: 800;
    color: #FFD700;
    margin-bottom: 6px;
  }

  .market-change {
    font-size: 12px;
    font-weight: 700;
  }

  .market-change.positive {
    color: #00FF88;
  }

  /* Security Footer */
  .security-footer {
    margin: 32px 0 0;
    display: flex;
    justify-content: center;
  }

  .security-badge {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 20px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    font-size: 11px;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .security-icon {
    font-size: 14px;
  }

  @media (max-width: 380px) {
    .portfolio-value {
      font-size: 36px;
      letter-spacing: -1px;
    }

    .portfolio-change {
      font-size: 14px;
    }
  }

  /* ── Wallet Switcher Pill ── */
  .wallet-switcher-wrap {
    position: relative;
    margin: -8px 0 18px 0;
    z-index: 50;
  }

  .wallet-pill {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(8, 6, 0, 0.88);
    border: 1.5px solid rgba(255, 215, 0, 0.4);
    border-radius: 999px;
    padding: 7px 16px 7px 12px;
    color: #FFD700;
    font-family: 'Courier New', monospace;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    cursor: pointer;
    width: 100%;
    text-align: left;
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    animation: pill-holo 5s ease infinite, pill-glow 5s ease infinite;
    transition: transform 0.12s ease;
  }

  .wallet-pill:active { transform: scale(0.98); }

  @keyframes pill-holo {
    0%, 100% { border-color: rgba(255, 215, 0, 0.45); background: rgba(8, 6, 0, 0.88); }
    33%       { border-color: rgba(0, 240, 255, 0.45); background: rgba(10, 8, 0, 0.88); }
    66%       { border-color: rgba(180, 80, 255, 0.4); background: rgba(10, 7, 0, 0.88); }
  }

  @keyframes pill-glow {
    0%, 100% { box-shadow: 0 0 12px rgba(255, 215, 0, 0.2), inset 0 0 8px rgba(255,215,0,0.04); }
    33%       { box-shadow: 0 0 12px rgba(0, 240, 255, 0.2), inset 0 0 8px rgba(0,240,255,0.04); }
    66%       { box-shadow: 0 0 12px rgba(180, 80, 255, 0.18), inset 0 0 8px rgba(180,80,255,0.04); }
  }

  .pill-roman {
    font-size: 14px;
    font-weight: 900;
    letter-spacing: 0.08em;
    min-width: 20px;
    text-align: center;
    text-shadow: 0 0 8px currentColor;
  }

  .pill-name {
    flex: 1;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-shadow: 0 0 6px rgba(0,255,65,0.6);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pill-count {
    font-size: 10px;
    opacity: 0.55;
    font-weight: 400;
  }

  .pill-chevron {
    font-size: 9px;
    opacity: 0.7;
  }

  /* Dropdown */
  .picker-dropdown {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    right: 0;
    background: rgba(8, 6, 0, 0.96);
    border: 1.5px solid rgba(255, 215, 0, 0.3);
    border-radius: 16px;
    overflow: hidden;
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6), 0 0 20px rgba(255,215,0,0.08);
  }

  .picker-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 12px 16px;
    background: none;
    border: none;
    border-bottom: 1px solid rgba(255,215,0,0.08);
    color: rgba(255, 215, 0, 0.75);
    font-family: 'Courier New', monospace;
    font-size: 12px;
    cursor: pointer;
    text-align: left;
    transition: background 0.12s ease;
  }

  .picker-row:last-child { border-bottom: none; }
  .picker-row:active { background: rgba(255,215,0,0.06); }

  .picker-row-active {
    background: rgba(255, 215, 0, 0.07);
    color: #FFD700;
  }

  .picker-roman {
    font-size: 13px;
    font-weight: 900;
    min-width: 22px;
    text-align: center;
    opacity: 0.6;
  }

  .roman-active {
    opacity: 1;
    text-shadow: 0 0 8px rgba(0,255,65,0.8);
  }

  .picker-name {
    flex: 1;
    font-weight: 700;
    font-size: 12px;
    letter-spacing: 0.05em;
  }

  .picker-addr {
    font-size: 10px;
    opacity: 0.4;
    font-family: 'Courier New', monospace;
  }

  .picker-active-dot {
    color: #FFD700;
    font-size: 8px;
    text-shadow: 0 0 6px rgba(0,255,65,0.9);
  }

  .picker-manage {
    display: block;
    width: 100%;
    padding: 11px 16px;
    background: rgba(255,215,0,0.04);
    border: none;
    border-top: 1px solid rgba(255,215,0,0.12);
    color: rgba(0,255,65,0.5);
    font-family: 'Courier New', monospace;
    font-size: 11px;
    letter-spacing: 0.06em;
    cursor: pointer;
    text-align: center;
  }

  .picker-manage:active { background: rgba(255,215,0,0.08); color: rgba(0,255,65,0.8); }

  :global(.android-skin) .portfolio-card {
    background: linear-gradient(165deg, rgba(18, 18, 28, 0.98) 0%, rgba(12, 12, 16, 0.98) 100%) !important;
    border: 1px solid rgba(255, 215, 0, 0.1) !important;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35), 0 2px 8px rgba(0, 0, 0, 0.2), 0 0 40px rgba(212, 168, 67, 0.05) !important;
    position: relative;
    overflow: hidden;
  }

  :global(.android-skin) .portfolio-value {
    background: linear-gradient(135deg, #fff 0%, #e8d5a0 50%, #d4a843 100%) !important;
    -webkit-background-clip: text !important;
    -webkit-text-fill-color: transparent !important;
    background-clip: text !important;
  }

  :global(.android-skin) .icon-btn {
    background: rgba(12, 12, 16, 0.95) !important;
    border: 1px solid rgba(255, 255, 255, 0.06) !important;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4) !important;
  }

  :global(.android-skin) .icon-btn:active {
    border-color: rgba(255, 215, 0, 0.2) !important;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3), 0 0 15px rgba(212, 168, 67, 0.1) !important;
  }

  :global(.android-skin) .icon-btn.history-btn,
  :global(.android-skin) .icon-btn.settings-btn,
  :global(.android-skin) .icon-btn.refresh-btn {
    background: rgba(12, 12, 16, 0.95) !important;
  }

  :global(.android-skin) .premium-badge {
    animation: none !important;
    background: rgba(255, 215, 0, 0.06) !important;
    border: 1px solid rgba(255, 215, 0, 0.15) !important;
    box-shadow: none !important;
  }

  :global(.android-skin) .picker-dropdown {
    background: rgba(12, 12, 16, 0.98) !important;
    border: 1px solid rgba(255, 255, 255, 0.06) !important;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5) !important;
  }

  :global(.android-skin) .wallet-pill {
    background: rgba(255, 255, 255, 0.03) !important;
    border: 1px solid rgba(255, 255, 255, 0.06) !important;
  }

  :global(.android-skin) .wallet-pill:active {
    border-color: rgba(255, 215, 0, 0.15) !important;
  }

  :global(.android-skin) .quick-actions .action-tile {
    background: rgba(12, 12, 16, 0.95) !important;
    border: 1px solid rgba(255, 255, 255, 0.06) !important;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4) !important;
    position: relative;
    overflow: hidden;
  }

  :global(.android-skin) .quick-actions .action-tile::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(255, 215, 0, 0.15), transparent);
    pointer-events: none;
  }

  :global(.android-skin) .quick-actions .action-tile:active {
    border-color: rgba(255, 215, 0, 0.2) !important;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3), 0 0 15px rgba(212, 168, 67, 0.08) !important;
  }

  :global(.android-skin) .market-card {
    background: rgba(12, 12, 16, 0.95) !important;
    border: 1px solid rgba(255, 255, 255, 0.06) !important;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4) !important;
  }

  :global(.android-skin) .elara-logo {
    filter: drop-shadow(0 0 8px rgba(255, 215, 0, 0.15)) !important;
  }

  :global(.android-skin) .performance-stats {
    background: rgba(255, 255, 255, 0.02) !important;
    border: 1px solid rgba(255, 255, 255, 0.04) !important;
  }
</style>