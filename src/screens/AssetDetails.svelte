<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import { slideIn } from '../utils/transitions';
  import { haptics } from '../utils/haptics';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';
  import { TransactionIndexer, type IndexedTransaction } from '../services/transactionIndexerGPT';
  import { priceCacheService } from '../services/priceCacheService';
  import { marketCapService } from '../services/marketCapService';
  import { WalletStorageService } from '../utils/walletStorage';
  import { 
    ArrowLeft, 
    TrendingUp, 
    TrendingDown, 
    BarChart3, 
    Gem, 
    ArrowUpRight, 
    ArrowDownLeft, 
    RefreshCw,
    Inbox
  } from 'lucide-svelte';

  export let asset: {
    symbol: string;
    name: string;
    icon: string;
    balance: number;
    balanceUSD: number;
    price: number;
    change24h: number;
  };
  export let onBack: () => void;
  export let onNavigate: (screen: string, data?: any) => void;

  let selectedTimeframe = '1D';
  let animatedPrice = 0;
  let animatedBalance = 0;
  let livePrice = asset.price;
  let priceChange24h = asset.change24h;
  let high24h = 0;
  let low24h = 0;
  let volume24h = 0;
  let priceHistory: number[] = [];
  let chartMin = 0;
  let chartMax = 0;
  let unsubscribePrices: (() => void) | null = null;
  let assetTransactions: IndexedTransaction[] = [];
  let loadingTransactions = true;

  const timeframes = ['1H', '1D', '1W', '1M', '1Y', 'ALL'];

  let marketCap = '';
  let stats = [
    { label: 'Market Cap', value: marketCap, icon: BarChart3 }
    // Commented out until APIs provide accurate data
    // { label: '24h Volume', value: '$0', icon: TrendingUp },
    // { label: '24h High', value: '$0', icon: TrendingUp },
    // { label: '24h Low', value: '$0', icon: TrendingDown }
  ];

  onMount(async () => {
    // Load real transaction history
    await loadTransactions();

    await loadCachedHistory();

    // Ensure price cache is initialized
    await priceCacheService.ensureInitialized();

    // Fetch initial price from centralized cache
    const priceData = priceCacheService.getPriceData(asset.symbol as 'BTC' | 'ITC');
    livePrice = priceData.price;
    priceChange24h = priceData.change24h;
    high24h = priceData.high24h || 0;
    low24h = priceData.low24h || 0;
    volume24h = priceData.volume24h || 0;
    
    console.log(`💰 ${asset.symbol} price loaded: $${livePrice.toFixed(asset.symbol === 'BTC' ? 2 : 4)} (${priceData.source})`);
    updateStats();

    // CRITICAL: Ensure price is set before chart generation
    if (livePrice <= 0) {
      console.error('❌ Price failed to load, livePrice =', livePrice);
      livePrice = asset.price || 0.15; // Fallback to asset prop or default
    }

    // If no cached history, generate initial chart data with slight variations
    if (priceHistory.length === 0 && livePrice > 0) {
      // Generate 20 historical points with realistic price movement
      const points = 20;
      const variation = livePrice * 0.02; // 2% variation range
      priceHistory = Array.from({ length: points }, (_, i) => {
        const progress = i / points;
        const randomFactor = Math.sin(progress * Math.PI * 2) * 0.5 + Math.random() * 0.5;
        return livePrice + (randomFactor - 0.5) * variation;
      });
      // Ensure last point is current price
      priceHistory[points - 1] = livePrice;
      updateChartRange();
      console.log('📈 Initialized chart with', points, 'simulated data points around $' + livePrice.toFixed(4));
    }

    // Animate price count-up AFTER price is loaded
    if (livePrice > 0) {
      animatePriceCountUp();
      console.log('✅ Animating price count-up to $' + livePrice.toFixed(4));
    } else {
      console.warn('⚠️ No valid price for animation, livePrice =', livePrice);
    }

    // Subscribe to real-time price updates from centralized cache
    unsubscribePrices = priceCacheService.onPriceUpdate((symbol, data) => {
      if (symbol === asset.symbol) {
        console.log('💰 Live price for', asset.symbol, ':', '$' + data.price.toFixed(4), `(${data.source})`);
        livePrice = data.price;
        priceChange24h = data.change24h;
        high24h = data.high24h || 0;
        low24h = data.low24h || 0;
        volume24h = data.volume24h || 0;
        updateStats();
        
        // Add to chart and maintain rolling window of 50 points
        priceHistory = [...priceHistory, data.price];
        if (priceHistory.length > 50) {
          priceHistory = priceHistory.slice(-50); // Keep last 50 points
        }
        updateChartRange();
      }
    });

  });

  onDestroy(() => {
    if (unsubscribePrices) {
      unsubscribePrices();
    }
  });

  function animatePriceCountUp() {
    const duration = 1200;
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easeOutCubic = 1 - Math.pow(1 - progress, 3);
      
      animatedPrice = livePrice * easeOutCubic;
      animatedBalance = asset.balance * livePrice * easeOutCubic;

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }

  function updateChartRange() {
    if (priceHistory.length > 0) {
      const min = Math.min(...priceHistory);
      const max = Math.max(...priceHistory);
      
      // If all prices are the same, add padding to show a visible line
      if (min === max) {
        const padding = min * 0.05 || 0.1; // 5% padding or 0.1 minimum
        chartMin = min - padding;
        chartMax = max + padding;
      } else {
        chartMin = min;
        chartMax = max;
      }
    }
  }

  async function updateStats() {
    // Update market cap for ITC
    if (asset.symbol === 'ITC' && livePrice > 0) {
      const mcData = await marketCapService.getITCMarketCap(livePrice);
      marketCap = marketCapService.formatMarketCap(mcData.marketCap);
    } else if (asset.symbol === 'BTC') {
      // Fetch BTC data to get real market cap
      const btcData = await PriceService.getBTCPriceData();
      if (btcData && btcData.marketCap > 0) {
        marketCap = marketCapService.formatMarketCap(btcData.marketCap);
      } else {
        marketCap = '$1.91T';
      }
    } else {
      marketCap = '$0';
    }
    
    stats = [
      { label: 'Market Cap', value: marketCap, icon: BarChart3 }
      // Commented out until APIs provide accurate data
      // { 
      //   label: '24h Volume', 
      //   value: volume24h > 0 ? `$${(volume24h / 1000000).toFixed(1)}M` : '$0', 
      //   icon: TrendingUp 
      // },
      // { 
      //   label: '24h High', 
      //   value: high24h > 0 ? formatCurrency(high24h) : '$0', 
      //   icon: TrendingUp 
      // },
      // { 
      //   label: '24h Low', 
      //   value: low24h > 0 ? formatCurrency(low24h) : '$0', 
      //   icon: TrendingDown 
      // }
    ];
  }

  async function loadTransactions() {
    try {
      loadingTransactions = true;
      const coin = asset.symbol as 'BTC' | 'ITC';
      
      // Get indexed transactions from TransactionIndexer
      const indexed = await TransactionIndexer.getIndexedTransactions(coin);
      
      // Sort by timestamp (newest first)
      assetTransactions = indexed.sort((a, b) => b.timestamp - a.timestamp);
      
      console.log(`📜 Loaded ${assetTransactions.length} real transactions for ${asset.symbol}`);
    } catch (error) {
      console.error('Failed to load transactions:', error);
      assetTransactions = [];
    } finally {
      loadingTransactions = false;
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

  function formatCryptoBalance(amount: number, symbol: string): string {
    // Bitcoin: 8 decimals, ITC: 8 decimals
    const decimals = 8;
    return amount.toFixed(decimals) + ' ' + symbol;
  }

  function formatPercent(value: number): string {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
  }

  function getTypeIcon(type: string) {
    return type === 'received' ? ArrowDownLeft : ArrowUpRight;
  }

  async function loadCachedHistory() {
    try {
      if (!('caches' in window)) return;
      
      const cacheKey = asset.symbol === 'BTC' ? 'vwap-btc' : 'vwap-itc';
      const cache = await caches.open('elara-vwap-cache-v2');
      const cachedResponse = await cache.match(cacheKey);
      
      if (cachedResponse) {
        const data = await cachedResponse.json();
        if (data.price > 0) {
          livePrice = data.price;
          priceChange24h = data.change24h || 0;
          high24h = data.high24h || 0;
          low24h = data.low24h || 0;
          volume24h = data.volume24h || 0;
        }
      }
    } catch (error) {
      // No cached data available
    }
  }

  function formatDate(timestamp: number): string {
    const date = new Date(timestamp * 1000); // Convert Unix timestamp to milliseconds
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }

  function formatTransactionAmount(tx: IndexedTransaction): string {
    const sign = tx.type === 'received' ? '+' : '-';
    return `${sign}${tx.amount.toFixed(8)} ${asset.symbol}`;
  }

  function getTransactionLabel(type: string): string {
    if (type === 'received') return 'Received';
    if (type === 'sent') return 'Sent';
    return 'Self Transfer';
  }
</script>

<div class="asset-details-pro" data-testid="screen-asset-details" in:slideIn={{ duration: 300 }} out:fade={{ duration: 200 }}>
  <HoneycombBackground />

  <div class="content-wrapper">
    <!-- Header -->
    <div class="header">
      <button class="back-btn" on:click={() => { haptics.light(); onBack(); }} data-testid="button-back">
        <ArrowLeft size={24} strokeWidth={2.5} />
      </button>
      <div class="header-center">
        <div class="asset-icon-wrapper {asset.symbol.toLowerCase()}">
          {#if asset.symbol === 'ITC'}
            <img src="/assets/itc-icon.png" alt="ITC" class="asset-icon-img-large" />
          {:else}
            <span class="asset-icon-large">{asset.icon}</span>
          {/if}
        </div>
        <div class="asset-title">
          <h1 class="asset-name">{asset.name}</h1>
          <div class="asset-symbol-badge">{asset.symbol}</div>
        </div>
      </div>
      <div class="live-indicator">
        <span class="pulse-dot"></span>
        <span class="live-text">LIVE</span>
      </div>
    </div>

    <!-- Price Hero Section -->
    <div class="price-hero">
      <div class="price-label">Current Price</div>
      <div class="price-value" data-testid="text-asset-price">
        {formatCurrency(animatedPrice)}
      </div>
      <div class="price-change-row">
        <div class="price-change {priceChange24h >= 0 ? 'positive' : 'negative'}">
          <svelte:component this={priceChange24h >= 0 ? TrendingUp : TrendingDown} size={18} strokeWidth={2.5} class="change-icon" />
          <span class="change-value">{formatPercent(priceChange24h)}</span>
          <span class="change-label">24h</span>
        </div>
      </div>
    </div>

    <!-- Holdings Card -->
    <div class="holdings-card">
      <div class="holdings-header">
        <div class="holdings-label">Your Holdings</div>
        <div class="holdings-badge">
          <Gem size={16} strokeWidth={2.5} class="badge-icon" />
          <span class="badge-text">Portfolio</span>
        </div>
      </div>
      
      <div class="holdings-grid">
        <div class="holding-item">
          <div class="holding-label">Amount</div>
          <div class="holding-value" data-testid="text-holdings-amount">
            {formatCryptoBalance(asset.balance, asset.symbol)}
          </div>
        </div>
        <div class="holding-divider"></div>
        <div class="holding-item">
          <div class="holding-label">Value</div>
          <div class="holding-value gold" data-testid="text-holdings-value">
            {formatCurrency(animatedBalance)}
          </div>
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="action-buttons">
      <button class="action-btn primary send-btn" on:click={() => { haptics.medium(); onNavigate('send', asset); }} data-testid="button-send-asset">
        <ArrowUpRight size={24} strokeWidth={2.5} class="action-btn-icon" />
        <div class="action-btn-label">Send</div>
      </button>
      <button class="action-btn primary receive-btn" on:click={() => { haptics.medium(); onNavigate('receive', asset); }} data-testid="button-receive-asset">
        <ArrowDownLeft size={24} strokeWidth={2.5} class="action-btn-icon" />
        <div class="action-btn-label">Receive</div>
      </button>
      <!-- Swap feature coming soon - disabled for launch
      <button class="action-btn secondary swap-btn" on:click={() => { haptics.medium(); onNavigate('swap', asset); }} data-testid="button-swap-asset">
        <RefreshCw size={24} strokeWidth={2.5} class="action-btn-icon" />
        <div class="action-btn-label">Swap</div>
      </button>
      -->
    </div>

    <!-- Price Chart -->
    <div class="chart-card">
      <div class="chart-header">
        <div class="chart-title">Price Chart</div>
        <!-- Timeframe selector commented out until historical feed is implemented
        <div class="timeframe-selector">
          {#each timeframes as tf}
            <button
              class="timeframe-btn {selectedTimeframe === tf ? 'active' : ''}"
              on:click={() => { selectedTimeframe = tf; haptics.light(); }}
              data-testid="timeframe-{tf}"
            >
              {tf}
            </button>
          {/each}
        </div>
        -->
      </div>

      <svg class="price-chart" viewBox="0 0 400 120" preserveAspectRatio="none">
        <defs>
          <linearGradient id="chartGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" style="stop-color: #FFD700; stop-opacity: 0.4" />
            <stop offset="100%" style="stop-color: #FFD700; stop-opacity: 0" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        
        <!-- Grid lines -->
        {#each Array(5) as _, i}
          <line
            x1="0"
            y1="{i * 30}"
            x2="400"
            y2="{i * 30}"
            stroke="rgba(255, 215, 0, 0.1)"
            stroke-width="1"
          />
        {/each}
        
        {#if priceHistory.length >= 1}
          {@const range = chartMax - chartMin}
          {@const stepX = priceHistory.length > 1 ? 400 / (priceHistory.length - 1) : 200}
          
          {#if priceHistory.length === 1}
            <!-- Single point: show as horizontal line with glow -->
            {@const yPos = 120 - ((priceHistory[0] - chartMin) / range) * 120}
            <line
              x1="0"
              y1={yPos}
              x2="400"
              y2={yPos}
              stroke="#FFD700"
              stroke-width="3"
              filter="url(#glow)"
            />
            <!-- Add a glowing point -->
            <circle
              cx="200"
              cy={yPos}
              r="5"
              fill="#FFD700"
              filter="url(#glow)"
            />
          {:else}
            <!-- Area fill -->
            <polygon
              points="{priceHistory.map((p, i) => `${i * stepX},${120 - ((p - chartMin) / range) * 120}`).join(' ')} 400,120 0,120"
              fill="url(#chartGradient)"
            />
            
            <!-- Line -->
            <polyline
              points={priceHistory.map((p, i) => `${i * stepX},${120 - ((p - chartMin) / range) * 120}`).join(' ')}
              fill="none"
              stroke="#FFD700"
              stroke-width="3"
              filter="url(#glow)"
            />
          {/if}
        {:else}
          <!-- Fallback: flat line if no data -->
          <line
            x1="0"
            y1="60"
            x2="400"
            y2="60"
            stroke="rgba(255, 215, 0, 0.3)"
            stroke-width="2"
            stroke-dasharray="5,5"
          />
          <text x="200" y="60" text-anchor="middle" fill="rgba(255, 215, 0, 0.6)" font-size="14" font-weight="500">
            📊 Collecting Real-Time Data...
          </text>
          <text x="200" y="80" text-anchor="middle" fill="rgba(255, 215, 0, 0.4)" font-size="10">
            VWAP updates every 66 seconds
          </text>
        {/if}
      </svg>
    </div>

    <!-- Market Stats -->
    {#if stats.length > 0}
      <div class="stats-section">
        <h3 class="section-title">Market Statistics</h3>
        <div class="stats-grid" class:single-stat={stats.length === 1}>
          {#each stats as stat, i}
            <div class="stat-card" style="animation-delay: {i * 0.1}s;">
              <svelte:component this={stat.icon} size={24} strokeWidth={2.5} class="stat-icon" />
              <div class="stat-content">
                <div class="stat-label">{stat.label}</div>
                <div class="stat-value">{stat.value}</div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Recent Transactions -->
    <div class="transactions-section">
      <div class="section-header">
        <h3 class="section-title">Recent Activity</h3>
        <div class="tx-count">
          {#if loadingTransactions}
            Loading...
          {:else}
            {assetTransactions.length} {assetTransactions.length === 1 ? 'transaction' : 'transactions'}
          {/if}
        </div>
      </div>
      
      {#if loadingTransactions}
        <div class="empty-state">
          <div class="empty-icon-wrapper">
            <RefreshCw size={48} strokeWidth={2} class="empty-icon spinning" />
          </div>
          <div class="empty-title">Loading Transactions...</div>
          <div class="empty-text">Fetching your transaction history</div>
        </div>
      {:else if assetTransactions.length === 0}
        <div class="empty-state">
          <div class="empty-icon-wrapper">
            <Inbox size={48} strokeWidth={2} class="empty-icon" />
          </div>
          <div class="empty-title">No Transactions Yet</div>
          <div class="empty-text">Your transaction history will appear here</div>
        </div>
      {:else}
        <div class="transaction-list">
          {#each assetTransactions.slice(0, 10) as tx, i}
            <div class="transaction-card" style="animation-delay: {i * 0.05}s;" data-testid="transaction-card-{i}">
              <div class="tx-icon-wrapper {tx.type}">
                <svelte:component this={getTypeIcon(tx.type)} size={20} strokeWidth={2.5} class="tx-icon" />
              </div>
              
              <div class="tx-details">
                <div class="tx-type">{getTransactionLabel(tx.type)}</div>
                <div class="tx-date">{formatDate(tx.timestamp)}</div>
              </div>
              
              <div class="tx-right">
                <div class="tx-amount {tx.type}">
                  {formatTransactionAmount(tx)}
                </div>
                <div class="tx-status {tx.status}" data-testid="tx-status">
                  {tx.status === 'confirmed' ? 'Confirmed' : 'Pending'}
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .asset-details-pro {
    position: relative;
    min-height: 100vh;
    background: var(--background-primary);
    overflow: hidden;
  }

  .content-wrapper {
    position: relative;
    margin: 0 auto;
    padding: 20px 20px 100px;
    z-index: 1;
  }

  /* Header */
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 32px;
    gap: 16px;
  }

  .back-btn {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: rgba(255, 215, 0, 0.1);
    border: 1px solid rgba(255, 215, 0, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s ease;
    flex-shrink: 0;
  }

  .back-icon {
    font-size: 20px;
    color: var(--text-primary);
  }

  .back-btn:hover {
    background: rgba(255, 215, 0, 0.2);
    border-color: rgba(255, 215, 0, 0.4);
    transform: translateX(-2px);
  }

  .header-center {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
  }

  .asset-icon-wrapper {
    width: 56px;
    height: 56px;
    border-radius: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 215, 0, 0.3);
  }

  .asset-icon-wrapper.btc {
    background: linear-gradient(135deg, rgba(247, 147, 26, 0.2), rgba(247, 147, 26, 0.1));
  }

  .asset-icon-wrapper.itc {
    background: rgba(10, 14, 26, 0.6);
    border: 1px solid rgba(255, 215, 0, 0.25);
  }

  .asset-icon-large {
    font-size: 32px;
  }

  .asset-icon-img-large {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    object-fit: cover;
    filter: drop-shadow(0 0 10px rgba(255, 215, 0, 0.6));
  }

  .asset-title {
    flex: 1;
  }

  .asset-name {
    font-size: 22px;
    font-weight: 800;
    color: var(--text-primary);
    margin: 0 0 4px 0;
    line-height: 1;
  }

  .asset-symbol-badge {
    font-size: 11px;
    font-weight: 700;
    color: rgba(255, 255, 255, 0.6);
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .live-indicator {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    background: rgba(0, 255, 136, 0.1);
    border: 1px solid rgba(0, 255, 136, 0.3);
    border-radius: 12px;
    flex-shrink: 0;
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

  .live-text {
    font-size: 10px;
    font-weight: 700;
    color: #00FF88;
    letter-spacing: 1px;
  }

  /* Price Hero */
  .price-hero {
    text-align: center;
    margin-bottom: 32px;
    padding: 24px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.1), rgba(255, 165, 0, 0.05));
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 24px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  }

  .price-label {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
    text-transform: uppercase;
    letter-spacing: 1.5px;
    margin-bottom: 12px;
    font-weight: 600;
  }

  .price-value {
    font-size: 56px;
    font-weight: 900;
    margin: 0 0 16px 0;
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    letter-spacing: -2px;
    line-height: 1;
  }

  .price-change-row {
    display: flex;
    justify-content: center;
  }

  .price-change {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 18px;
    font-weight: 700;
    padding: 8px 16px;
    border-radius: 12px;
  }

  .price-change.positive {
    color: #00FF88;
    background: rgba(0, 255, 136, 0.1);
  }

  .price-change.negative {
    color: #FF4466;
    background: rgba(255, 68, 102, 0.1);
  }

  .change-icon {
    font-size: 20px;
  }

  .change-label {
    font-size: 12px;
    opacity: 0.7;
  }

  /* Holdings Card */
  .holdings-card {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 20px;
    padding: 20px;
    margin-bottom: 24px;
    backdrop-filter: blur(20px);
  }

  .holdings-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }

  .holdings-label {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary);
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .holdings-badge {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    background: rgba(255, 215, 0, 0.1);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 10px;
    font-size: 11px;
    font-weight: 700;
    color: #FFD700;
  }

  .badge-icon {
    font-size: 14px;
  }

  .holdings-grid {
    display: flex;
    align-items: center;
    gap: 20px;
  }

  .holding-item {
    flex: 1;
  }

  .holding-label {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
    margin-bottom: 8px;
    text-transform: uppercase;
    letter-spacing: 1px;
    font-weight: 600;
  }

  .holding-value {
    font-size: 20px;
    font-weight: 800;
    color: var(--text-primary);
  }

  .holding-value.gold {
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .holding-divider {
    width: 1px;
    height: 40px;
    background: rgba(255, 215, 0, 0.2);
  }

  /* Action Buttons */
  .action-buttons {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-bottom: 32px;
  }

  .action-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 18px 12px;
    border-radius: 16px;
    cursor: pointer;
    transition: all 0.2s ease;
    border: 1px solid rgba(255, 215, 0, 0.2);
  }

  .action-btn.primary {
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.15), rgba(255, 165, 0, 0.1));
  }

  .action-btn.secondary {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.1);
  }

  .action-btn:hover {
    transform: translateY(-4px);
    box-shadow: 0 8px 24px rgba(255, 215, 0, 0.2);
    border-color: rgba(255, 215, 0, 0.4);
  }

  .action-btn-icon {
    font-size: 32px;
    line-height: 1;
  }

  .action-btn-label {
    font-size: 12px;
    font-weight: 700;
    color: var(--text-primary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  /* Chart Card */
  .chart-card {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 20px;
    padding: 20px;
    margin-bottom: 32px;
    backdrop-filter: blur(20px);
  }

  .chart-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
  }

  .chart-title {
    font-size: 16px;
    font-weight: 800;
    color: var(--text-primary);
  }

  .timeframe-selector {
    display: flex;
    gap: 4px;
  }

  .timeframe-btn {
    padding: 6px 10px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    color: rgba(255, 255, 255, 0.6);
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .timeframe-btn:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .timeframe-btn.active {
    background: rgba(255, 215, 0, 0.2);
    border-color: rgba(255, 215, 0, 0.4);
    color: #FFD700;
  }

  .price-chart {
    width: 100%;
    height: 120px;
  }

  /* Market Stats */
  .stats-section {
    margin-bottom: 32px;
  }

  .section-title {
    font-size: 18px;
    font-weight: 800;
    color: var(--text-primary);
    margin: 0 0 16px 0;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }

  .stats-grid.single-stat {
    grid-template-columns: 1fr;
  }

  .stat-card {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    padding: 16px;
    display: flex;
    align-items: center;
    gap: 12px;
    animation: slideUp 0.5s ease backwards;
  }

  @keyframes slideUp {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .stat-icon {
    font-size: 28px;
    line-height: 1;
  }

  .stat-content {
    flex: 1;
  }

  .stat-label {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
    margin-bottom: 6px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    font-weight: 600;
  }

  .stat-value {
    font-size: 16px;
    font-weight: 800;
    color: #FFD700;
  }

  /* Transactions */
  .transactions-section {
    margin-bottom: 32px;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }

  .tx-count {
    font-size: 12px;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .transaction-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .transaction-card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 16px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    transition: all 0.2s ease;
    animation: slideUp 0.4s ease backwards;
  }

  .transaction-card:hover {
    background: rgba(255, 215, 0, 0.05);
    border-color: rgba(255, 215, 0, 0.4);
    transform: translateY(-2px);
  }

  .tx-icon-wrapper {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
    flex-shrink: 0;
  }

  .tx-icon-wrapper.received {
    background: rgba(0, 255, 136, 0.15);
    border: 1px solid rgba(0, 255, 136, 0.3);
    color: #00FF88;
  }

  .tx-icon-wrapper.sent {
    background: rgba(255, 215, 0, 0.15);
    border: 1px solid rgba(255, 215, 0, 0.3);
    color: #FFD700;
  }

  .tx-details {
    flex: 1;
  }

  .tx-type {
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 4px;
  }

  .tx-date {
    font-size: 12px;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .tx-right {
    text-align: right;
  }

  .tx-amount {
    font-size: 16px;
    font-weight: 800;
    margin-bottom: 4px;
  }

  .tx-amount.received {
    color: #00FF88;
  }

  .tx-amount.sent {
    color: var(--text-primary);
  }

  .tx-status {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .tx-status.confirmed {
    color: rgba(0, 255, 136, 0.8);
  }

  /* Empty State */
  .empty-state {
    text-align: center;
    padding: 48px 24px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 20px;
  }

  .empty-icon-wrapper {
    margin-bottom: 16px;
  }

  .empty-icon {
    color: rgba(255, 215, 0, 0.5);
    filter: drop-shadow(0 0 8px rgba(255, 215, 0, 0.3));
  }

  .empty-title {
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 8px;
  }

  .empty-text {
    font-size: 14px;
    color: var(--text-secondary);
  }

  .empty-icon.spinning {
    animation: spin 1.5s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
</style>

