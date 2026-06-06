<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import Badge from '../components/Badge.svelte';
  import SecurityBadge from '../components/SecurityBadge.svelte';
  import NetworkStatus from '../components/NetworkStatus.svelte';
  import { mockPortfolio, mockAssets } from '../services/mockData';
  import { priceCacheService } from '../services/priceCacheService';
  import { haptics } from '../utils/haptics';

  export let onNavigate: (screen: string) => void = () => {};
  export let onAssetClick: (asset: any) => void = () => {};

  let displayValue = 0;
  let targetValue = mockPortfolio.totalUSD;
  let animating = false;
  let realITCPrice = 0.155;
  let assets = mockAssets;
  
  // 4D Parallax state
  let mouseX = 0;
  let mouseY = 0;
  let scrollY = 0;
  let tiltX = 0;
  let tiltY = 0;

  onMount(async () => {
    // Ensure price cache is initialized
    await priceCacheService.ensureInitialized();
    
    // Fetch real ITC price from centralized cache
    realITCPrice = priceCacheService.getPrice('ITC');
    console.log('💰 ITC price loaded:', realITCPrice);
    
    // Update ITC asset with real price
    assets = mockAssets.map(asset => {
      if (asset.symbol === 'ITC') {
        const balanceUSD = asset.balance * realITCPrice;
        return {
          ...asset,
          price: realITCPrice,
          balanceUSD
        };
      }
      return asset;
    });
    
    // Recalculate total portfolio value
    const btcValue = assets.find(a => a.symbol === 'BTC')?.balanceUSD || 0;
    const itcValue = assets.find(a => a.symbol === 'ITC')?.balanceUSD || 0;
    targetValue = btcValue + itcValue;
    
    animateCountUp();
  });

  function animateCountUp() {
    animating = true;
    const duration = 1000;
    const start = 0;
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      const easeOutCubic = 1 - Math.pow(1 - progress, 3);
      displayValue = start + (targetValue - start) * easeOutCubic;

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        animating = false;
      }
    };

    requestAnimationFrame(animate);
  }

  function handleMouseMove(event: MouseEvent) {
    const { clientX, clientY } = event;
    const { innerWidth, innerHeight } = window;
    
    mouseX = (clientX / innerWidth - 0.5) * 2;
    mouseY = (clientY / innerHeight - 0.5) * 2;
    
    tiltX = mouseY * 5;
    tiltY = -mouseX * 5;
  }

  function handleScroll() {
    scrollY = window.scrollY;
  }

  onMount(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('scroll', handleScroll);
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('scroll', handleScroll);
    };
  });

  function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  }

  function formatChange(value: number): string {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${formatCurrency(value)}`;
  }

  function formatPercent(value: number): string {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
  }
</script>

<div class="dashboard-4d" data-testid="screen-dashboard" in:fade={{ duration: 300 }}>
  <!-- 4D Perspective Grid Background -->
  <div class="perspective-world">
    <div class="grid-3d" style="transform: translateY({scrollY * 0.3}px)">
      <svg class="spatial-grid" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="gridGold" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" style="stop-color:#FFD700;stop-opacity:0.3" />
            <stop offset="100%" style="stop-color:#FFD700;stop-opacity:0" />
          </linearGradient>
        </defs>
        
        <!-- Perspective grid lines -->
        {#each Array(20) as _, i}
          <line 
            x1="0" 
            y1="{i * 40}" 
            x2="800" 
            y2="{i * 40}" 
            stroke="url(#gridGold)" 
            stroke-width="1"
            opacity="{0.1 + (i / 20) * 0.2}"
          />
          <line 
            x1="{i * 40}" 
            y1="0" 
            x2="{i * 40}" 
            y2="800" 
            stroke="url(#gridGold)" 
            stroke-width="1"
            opacity="{0.1 + (i / 20) * 0.2}"
          />
        {/each}
      </svg>
    </div>
    
    <!-- Floating 3D particles -->
    <div class="particles-3d">
      {#each Array(15) as _, i}
        <div 
          class="particle-3d"
          style="
            left: {Math.random() * 100}%;
            top: {Math.random() * 100}%;
            animation-delay: {Math.random() * 3}s;
            transform: translateZ({50 + Math.random() * 200}px);
          "
        ></div>
      {/each}
    </div>
  </div>

  <div class="dashboard-container">
    <!-- Top Nav -->
    <div class="top-nav depth-layer-1" style="transform: translateZ(100px) translateY({scrollY * -0.1}px)">
      <button class="icon-btn-3d" on:click={() => { haptics.light(); onNavigate('history'); }} data-testid="button-history">
        📜
      </button>
      <button class="icon-btn-3d" on:click={() => { haptics.light(); onNavigate('settings'); }} data-testid="button-settings">
        ⚙️
      </button>
    </div>

    <!-- Security & Network Status -->
    <div class="status-bar depth-layer-1" style="transform: translateZ(90px) translateY({scrollY * -0.05}px)">
      <SecurityBadge type="secured" />
      <NetworkStatus />
    </div>

    <!-- 4D Portfolio Header -->
    <div 
      class="portfolio-4d depth-layer-2" 
      style="transform: 
        translateZ(150px) 
        rotateX({tiltX}deg) 
        rotateY({tiltY}deg)
        translateY({scrollY * -0.15}px)
      "
    >
      <div class="greeting-3d">Welcome back</div>
      
      <div class="value-container-4d">
        <div class="value-glow"></div>
        <h1 class="total-value-4d" data-testid="text-portfolio-total">
          {formatCurrency(displayValue)}
        </h1>
        <div class="value-reflection"></div>
      </div>
      
      <div class="change-3d {mockPortfolio.change24h >= 0 ? 'positive' : 'negative'}" data-testid="text-portfolio-change">
        <span class="change-amount">{formatChange(mockPortfolio.change24h)}</span>
        <span class="change-percent">{formatPercent(mockPortfolio.change24hPercent)}</span>
        <span class="change-arrow">{mockPortfolio.change24h >= 0 ? '↗' : '↘'}</span>
      </div>
      
      <!-- 3D Orbital Rings -->
      <div class="orbital-rings">
        <div class="ring ring-1"></div>
        <div class="ring ring-2"></div>
        <div class="ring ring-3"></div>
      </div>
    </div>

    <!-- 4D Mini Chart -->
    <div 
      class="chart-4d depth-layer-2" 
      style="transform: translateZ(120px) translateY({scrollY * -0.2}px)"
    >
      <svg class="mini-chart-3d" viewBox="0 0 300 60" preserveAspectRatio="none">
        <defs>
          <linearGradient id="chart4D" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" style="stop-color: #FFD700; stop-opacity: 0.5" />
            <stop offset="100%" style="stop-color: #FFD700; stop-opacity: 0" />
          </linearGradient>
          <filter id="chartGlow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        {#if mockPortfolio.chart && mockPortfolio.chart.length > 0}
          {@const minValue = Math.min(...mockPortfolio.chart)}
          {@const maxValue = Math.max(...mockPortfolio.chart)}
          {@const range = maxValue - minValue || 1}
          
          <!-- Filled area -->
          <polygon
            points="0,60 {mockPortfolio.chart.map((p, i) => `${i * (300 / (mockPortfolio.chart.length - 1))},${60 - ((p - minValue) / range) * 60}`).join(' ')} 300,60"
            fill="url(#chart4D)"
          />
          
          <!-- Glowing line -->
          <polyline
            points={mockPortfolio.chart.map((p, i) => `${i * (300 / (mockPortfolio.chart.length - 1))},${60 - ((p - minValue) / range) * 60}`).join(' ')}
            fill="none"
            stroke="#FFD700"
            stroke-width="3"
            filter="url(#chartGlow)"
          />
        {/if}
      </svg>
    </div>

    <!-- Quick Actions in 3D -->
    <div class="quick-actions-3d depth-layer-2" style="transform: translateZ(110px)">
      <Button variant="primary" size="md" fullWidth={false} on:click={() => onNavigate('send')} data-testid="button-send">
        Send
      </Button>
      <Button variant="secondary" size="md" fullWidth={false} on:click={() => onNavigate('receive')} data-testid="button-receive">
        Receive
      </Button>
      <Button variant="ghost" size="md" fullWidth={false} on:click={() => onNavigate('swap')} data-testid="button-swap">
        Swap
      </Button>
    </div>

    <!-- 4D Assets Cards -->
    <div class="assets-4d">
      <h2 class="section-title-3d depth-layer-1" style="transform: translateZ(80px)">Assets</h2>
      
      {#each assets as asset, index}
        <div 
          class="asset-card-4d depth-layer-3"
          style="
            transform: 
              translateZ({200 + index * 20}px) 
              rotateX({tiltX * 0.5}deg) 
              rotateY({tiltY * 0.5}deg)
              translateY({scrollY * -0.3}px);
            animation-delay: {index * 0.1}s;
          "
          on:click={() => onAssetClick(asset)}
          data-testid="card-asset-{asset.symbol}"
        >
          <div class="card-depth-shadow"></div>
          <div class="card-glow"></div>
          
          <div class="asset-content">
            <div class="asset-icon-4d">
              <div class="icon-orbit"></div>
              <span class="icon-symbol">{asset.icon}</span>
            </div>
            
            <div class="asset-info-4d">
              <div class="asset-name-3d">{asset.name}</div>
              <div class="asset-amount-3d">
                {asset.balance} {asset.symbol}
              </div>
            </div>
            
            <div class="asset-value-4d">
              <div class="value-spatial" data-testid="text-asset-value-{asset.symbol}">
                {formatCurrency(asset.balanceUSD)}
              </div>
              <div class="change-spatial {asset.change24h >= 0 ? 'positive' : 'negative'}">
                {formatPercent(asset.change24h)} {asset.change24h >= 0 ? '↗' : '↘'}
              </div>
            </div>
          </div>
          
          {#if asset.symbol === 'ITC'}
            <div class="staking-badge-3d">
              <Badge variant="success" icon="🍞">Baking Active • ${realITCPrice.toFixed(3)} VWAP</Badge>
            </div>
          {/if}
          
          <!-- 3D Edge highlights -->
          <div class="edge-glow top"></div>
          <div class="edge-glow right"></div>
          <div class="edge-glow bottom"></div>
          <div class="edge-glow left"></div>
        </div>
      {/each}
    </div>
  </div>
</div>

<style>
  .dashboard-4d {
    position: relative;
    min-height: 100vh;
    background: #0A0A0F;
    perspective: 1500px;
    perspective-origin: 50% 50%;
    overflow-x: hidden;
  }

  .perspective-world {
    position: fixed;
    inset: 0;
    pointer-events: none;
    transform-style: preserve-3d;
  }

  .grid-3d {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
    animation: gridPulse 10s ease-in-out infinite;
  }

  @keyframes gridPulse {
    0%, 100% { opacity: 0.3; transform: translateY(0) rotateX(60deg); }
    50% { opacity: 0.5; transform: translateY(20px) rotateX(58deg); }
  }

  .spatial-grid {
    width: 100%;
    height: 100%;
    transform: rotateX(60deg) translateZ(-200px);
    transform-style: preserve-3d;
  }

  .particles-3d {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
  }

  .particle-3d {
    position: absolute;
    width: 6px;
    height: 6px;
    background: radial-gradient(circle, #FFD700, transparent);
    border-radius: 50%;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.8);
    animation: float3D 6s ease-in-out infinite;
    transform-style: preserve-3d;
  }

  @keyframes float3D {
    0%, 100% { 
      transform: translate3d(0, 0, 50px); 
      opacity: 0.3; 
    }
    50% { 
      transform: translate3d(0, -50px, 200px); 
      opacity: 0.8; 
    }
  }

  .dashboard-container {
    position: relative;
    padding: 24px;
    max-width: 480px;
    margin: 0 auto;
    min-height: 100vh;
    transform-style: preserve-3d;
  }

  .depth-layer-1,
  .depth-layer-2,
  .depth-layer-3 {
    transform-style: preserve-3d;
    transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  }

  /* Top Nav 3D */
  .top-nav {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-bottom: 8px;
  }

  .icon-btn-3d {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: rgba(255, 215, 0, 0.05);
    border: 1px solid rgba(255, 215, 0, 0.2);
    font-size: 20px;
    cursor: pointer;
    transition: all 0.3s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 8px 32px rgba(255, 215, 0, 0.1);
    transform-style: preserve-3d;
  }

  .icon-btn-3d:hover {
    background: rgba(255, 215, 0, 0.1);
    transform: translateZ(20px);
    box-shadow: 0 16px 48px rgba(255, 215, 0, 0.3);
  }

  .status-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }

  /* 4D Portfolio Header */
  .portfolio-4d {
    position: relative;
    text-align: center;
    margin: 32px 0;
    transform-style: preserve-3d;
  }

  .greeting-3d {
    font-size: 14px;
    color: rgba(255, 215, 0, 0.7);
    margin-bottom: 12px;
    letter-spacing: 2px;
    text-transform: uppercase;
  }

  .value-container-4d {
    position: relative;
    display: inline-block;
    margin: 16px 0;
    transform-style: preserve-3d;
  }

  .value-glow {
    position: absolute;
    inset: -20px;
    background: radial-gradient(circle, rgba(255, 215, 0, 0.3), transparent 70%);
    filter: blur(30px);
    animation: glowPulse 3s ease-in-out infinite;
    transform: translateZ(-10px);
  }

  @keyframes glowPulse {
    0%, 100% { opacity: 0.5; transform: translateZ(-10px) scale(1); }
    50% { opacity: 1; transform: translateZ(-10px) scale(1.1); }
  }

  .total-value-4d {
    position: relative;
    font-size: 56px;
    font-weight: 800;
    margin: 0;
    line-height: 1.2;
    background: linear-gradient(135deg, #FFD700, #FFA500, #FFD700);
    background-size: 200% 200%;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    animation: goldShimmer 3s ease-in-out infinite;
    text-shadow: 
      0 0 40px rgba(255, 215, 0, 0.5),
      0 0 80px rgba(255, 215, 0, 0.3);
    transform: translateZ(50px);
  }

  @keyframes goldShimmer {
    0%, 100% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
  }

  .value-reflection {
    position: absolute;
    bottom: -30px;
    left: 0;
    right: 0;
    height: 30px;
    background: linear-gradient(to bottom, rgba(255, 215, 0, 0.2), transparent);
    filter: blur(10px);
    transform: scaleY(-1) translateZ(-20px);
    opacity: 0.3;
  }

  .change-3d {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    font-size: 16px;
    font-weight: 600;
    margin-top: 16px;
    transform: translateZ(30px);
  }

  .change-3d.positive {
    color: #00FF88;
  }

  .change-3d.negative {
    color: #FF4466;
  }

  .change-percent {
    opacity: 0.8;
  }

  .change-arrow {
    font-size: 24px;
    animation: bounceArrow 1s ease-in-out infinite;
  }

  @keyframes bounceArrow {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-5px); }
  }

  /* Orbital Rings */
  .orbital-rings {
    position: absolute;
    inset: -50px;
    pointer-events: none;
    transform-style: preserve-3d;
  }

  .ring {
    position: absolute;
    inset: 0;
    border: 1px solid rgba(255, 215, 0, 0.1);
    border-radius: 50%;
    animation: orbitRotate 20s linear infinite;
  }

  .ring-1 {
    transform: rotateX(60deg) translateZ(0px);
    animation-duration: 15s;
  }

  .ring-2 {
    transform: rotateX(45deg) translateZ(20px);
    animation-duration: 20s;
    animation-direction: reverse;
  }

  .ring-3 {
    transform: rotateX(75deg) translateZ(-20px);
    animation-duration: 25s;
  }

  @keyframes orbitRotate {
    from { transform: rotateX(var(--rotate-x, 60deg)) translateZ(var(--z, 0px)) rotateZ(0deg); }
    to { transform: rotateX(var(--rotate-x, 60deg)) translateZ(var(--z, 0px)) rotateZ(360deg); }
  }

  /* 4D Chart */
  .chart-4d {
    margin: 24px 0;
    height: 80px;
    border-radius: 20px;
    overflow: hidden;
    background: rgba(0, 0, 0, 0.3);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(255, 215, 0, 0.2);
    box-shadow: 
      0 10px 40px rgba(255, 215, 0, 0.2),
      inset 0 1px 0 rgba(255, 215, 0, 0.1);
    transform-style: preserve-3d;
  }

  .mini-chart-3d {
    width: 100%;
    height: 100%;
  }

  /* Quick Actions 3D */
  .quick-actions-3d {
    display: flex;
    gap: 12px;
    margin: 32px 0;
  }

  /* 4D Asset Cards */
  .assets-4d {
    display: flex;
    flex-direction: column;
    gap: 16px;
    transform-style: preserve-3d;
  }

  .section-title-3d {
    font-size: 20px;
    font-weight: 700;
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin: 0 0 20px 0;
  }

  .asset-card-4d {
    position: relative;
    padding: 24px;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(20px);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 20px;
    cursor: pointer;
    transform-style: preserve-3d;
    transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
    animation: cardFloat 3s ease-in-out infinite;
  }

  @keyframes cardFloat {
    0%, 100% { transform: translateZ(var(--z, 200px)) translateY(0); }
    50% { transform: translateZ(var(--z, 200px)) translateY(-10px); }
  }

  .asset-card-4d:hover {
    transform: translateZ(250px) rotateX(5deg) rotateY(-5deg) !important;
    border-color: rgba(255, 215, 0, 0.6);
    box-shadow: 
      0 30px 80px rgba(255, 215, 0, 0.4),
      inset 0 1px 0 rgba(255, 215, 0, 0.3);
  }

  .card-depth-shadow {
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, transparent, rgba(255, 215, 0, 0.05));
    border-radius: 20px;
    transform: translateZ(-10px);
    opacity: 0;
    transition: opacity 0.3s ease;
  }

  .asset-card-4d:hover .card-depth-shadow {
    opacity: 1;
  }

  .card-glow {
    position: absolute;
    inset: -2px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.2), rgba(255, 165, 0, 0.1));
    border-radius: 20px;
    filter: blur(15px);
    opacity: 0;
    transition: opacity 0.3s ease;
    transform: translateZ(-5px);
  }

  .asset-card-4d:hover .card-glow {
    opacity: 1;
  }

  .asset-content {
    position: relative;
    display: flex;
    align-items: center;
    gap: 16px;
    transform: translateZ(10px);
  }

  .asset-icon-4d {
    position: relative;
    width: 56px;
    height: 56px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 215, 0, 0.1);
    border-radius: 16px;
    border: 1px solid rgba(255, 215, 0, 0.3);
    transform-style: preserve-3d;
  }

  .icon-orbit {
    position: absolute;
    inset: -8px;
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 20px;
    animation: iconOrbit 3s linear infinite;
  }

  @keyframes iconOrbit {
    from { transform: rotateZ(0deg); }
    to { transform: rotateZ(360deg); }
  }

  .icon-symbol {
    font-size: 32px;
    transform: translateZ(20px);
  }

  .asset-info-4d {
    flex: 1;
  }

  .asset-name-3d {
    font-size: 18px;
    font-weight: 700;
    color: #FFD700;
    margin-bottom: 6px;
  }

  .asset-amount-3d {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.6);
    font-family: 'Monaco', monospace;
  }

  .asset-value-4d {
    text-align: right;
  }

  .value-spatial {
    font-size: 18px;
    font-weight: 700;
    color: #FFF;
    margin-bottom: 6px;
    text-shadow: 0 2px 10px rgba(255, 215, 0, 0.3);
  }

  .change-spatial {
    font-size: 14px;
    font-weight: 600;
  }

  .change-spatial.positive {
    color: #00FF88;
  }

  .change-spatial.negative {
    color: #FF4466;
  }

  .staking-badge-3d {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid rgba(255, 215, 0, 0.2);
    transform: translateZ(5px);
  }

  /* 3D Edge Glows */
  .edge-glow {
    position: absolute;
    background: linear-gradient(90deg, transparent, rgba(255, 215, 0, 0.4), transparent);
    opacity: 0;
    transition: opacity 0.3s ease;
  }

  .edge-glow.top {
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
  }

  .edge-glow.bottom {
    bottom: 0;
    left: 0;
    right: 0;
    height: 2px;
  }

  .edge-glow.left {
    top: 0;
    bottom: 0;
    left: 0;
    width: 2px;
  }

  .edge-glow.right {
    top: 0;
    bottom: 0;
    right: 0;
    width: 2px;
  }

  .asset-card-4d:hover .edge-glow {
    opacity: 1;
  }
</style>
