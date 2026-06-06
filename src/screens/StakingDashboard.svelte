<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import Badge from '../components/Badge.svelte';
  import WebView from '../components/WebView.svelte';
  import { mockStakingRewards } from '../services/mockData';
  import { toastStore } from '../stores/toastStore';
  import { haptics } from '../utils/haptics';
  import { Flame } from 'lucide-svelte';
  
  // WebView configuration
  let showWebView = true; // Open by default
  let webViewUrl = 'https://wallet.interchained.org';

  let stakingBalance = 1000;
  let stakingAPY = 12.5;
  let totalRewards = 125.30;
  let claimableRewards = 12.5;
  let animatedAPY = 0;
  let claiming = false;

  onMount(() => {
    // Animate APY number
    const duration = 1000;
    const start = 0;
    const target = stakingAPY;
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      animatedAPY = start + (target - start) * progress;

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  });

  async function handleClaim() {
    if (claiming) return;
    
    if (claimableRewards <= 0) {
      toastStore.show('No rewards to claim', 'info');
      return;
    }
    
    claiming = true;
    const claimAmount = claimableRewards;
    haptics.medium();
    
    console.log('🎁 Starting claim for:', claimAmount, 'ITC');
    
    // Simulate claim transaction
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    // Update state
    claimableRewards = 0;
    totalRewards += claimAmount;
    
    console.log('✅ Claim complete. Showing toast...');
    haptics.success();
    const toastId = toastStore.show(`Claimed ${claimAmount.toFixed(2)} ITC rewards!`, 'success', 4000);
    console.log('📢 Toast shown with ID:', toastId);
    
    claiming = false;
  }

  function handleStake() {
    haptics.light();
    toastStore.show('Staking feature coming soon!', 'info');
  }

  function handleUnstake() {
    haptics.light();
    toastStore.show('Unstaking feature coming soon!', 'info');
  }
</script>

<div class="staking-dashboard" data-testid="screen-staking">
  <!-- Commented out - using WebView instead -->
  <!-- 
  <div class="hero">
    <div class="icon">🍞</div>
    <h1 class="title">Baking Active</h1>
    <p class="subtitle">Earn passive rewards with Interchained staking</p>
  </div>

  <Card glass={true} padding="lg">
    <div class="apy-section">
      <div class="apy-label">Current APY</div>
      <div class="apy-value" data-testid="text-staking-apy">
        {animatedAPY.toFixed(2)}%
      </div>
      <div class="apy-badge">
        <Badge variant="success" icon="🔥">High Yield</Badge>
      </div>
    </div>
  </Card>

  <Card glass={true} padding="md">
    <div class="stat-row">
      <div class="stat-label">Staked Balance</div>
      <div class="stat-value" data-testid="text-staked-balance">
        {stakingBalance.toLocaleString()} ITC
      </div>
    </div>
  </Card>

  <Card glass={true} padding="md">
    <div class="rewards-header">
      <h3 class="section-title">Rewards</h3>
    </div>
    
    <div class="rewards-grid">
      <div class="reward-stat">
        <div class="reward-label">Total Earned</div>
        <div class="reward-value" data-testid="text-total-rewards">
          {totalRewards.toFixed(2)} ITC
        </div>
      </div>
      
      <div class="reward-stat">
        <div class="reward-label">Claimable</div>
        <div class="reward-value claimable" data-testid="text-claimable-rewards">
          {claimableRewards.toFixed(2)} ITC
        </div>
      </div>
    </div>

    <Button 
      variant="primary" 
      size="md" 
      fullWidth={true} 
      on:click={handleClaim}
      disabled={claiming || claimableRewards <= 0}
      data-testid="button-claim-rewards"
    >
      {claiming ? 'Claiming...' : 'Claim Rewards'}
    </Button>
  </Card>

  <div class="rewards-history">
    <h3 class="section-title">Recent Rewards</h3>
    
    {#each mockStakingRewards as reward}
      <Card glass={true} padding="sm" clickable={false}>
        <div class="history-item">
          <div class="history-icon">🎁</div>
          <div class="history-info">
            <div class="history-amount">+{reward.amount.toFixed(2)} ITC</div>
            <div class="history-date">
              {new Date(reward.date).toLocaleDateString()}
            </div>
          </div>
          <div class="history-apy">
            {reward.apy.toFixed(1)}% APY
          </div>
        </div>
      </Card>
    {/each}
  </div>

  <div class="actions">
    <Button 
      variant="secondary" 
      size="md" 
      fullWidth={false} 
      on:click={handleStake}
      data-testid="button-stake-more"
    >
      Stake More
    </Button>
    <Button 
      variant="ghost" 
      size="md" 
      fullWidth={false} 
      on:click={handleUnstake}
      data-testid="button-unstake"
    >
      Unstake
    </Button>
  </div>
  -->

  <!-- WebView - Full Screen -->
  {#if showWebView}
    <div class="webview-fullscreen">
      <WebView 
        url={webViewUrl}
        title="Interchained Wallet"
        height="calc(100vh - 80px)"
        allowFullscreen={true}
      />
    </div>
  {/if}
</div>

<style>
  .staking-dashboard {
    padding: 0;
    max-width: 100%;
    margin: 0;
    min-height: 100vh;
    height: 100vh;
    overflow: hidden;
  }

  .hero {
    text-align: center;
    margin-bottom: 32px;
  }

  .icon {
    font-size: 64px;
    margin-bottom: 16px;
    animation: float 3s ease-in-out infinite;
  }

  @keyframes float {
    0%, 100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-10px);
    }
  }

  .title {
    font-size: 32px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 8px 0;
    background: linear-gradient(135deg, #00FF94, #00D4AA);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .subtitle {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0;
  }

  .apy-section {
    text-align: center;
  }

  .apy-label {
    font-size: 14px;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 12px;
  }

  .apy-value {
    font-size: 56px;
    font-weight: 700;
    color: var(--success);
    margin-bottom: 16px;
    line-height: 1;
  }

  .apy-badge {
    display: flex;
    justify-content: center;
  }

  .stat-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .stat-label {
    font-size: 14px;
    color: var(--text-secondary);
  }

  .stat-value {
    font-size: 20px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .rewards-header {
    margin-bottom: 16px;
  }

  .section-title {
    font-size: 18px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 16px 0;
  }

  .rewards-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-bottom: 24px;
  }

  .reward-stat {
    text-align: center;
  }

  .reward-label {
    font-size: 12px;
    color: var(--text-secondary);
    margin-bottom: 8px;
  }

  .reward-value {
    font-size: 18px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .reward-value.claimable {
    color: var(--success);
  }

  .rewards-history {
    margin-top: 32px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .history-item {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .history-icon {
    font-size: 24px;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 255, 148, 0.1);
    border-radius: 12px;
  }

  .history-info {
    flex: 1;
  }

  .history-amount {
    font-size: 16px;
    font-weight: 600;
    color: var(--success);
    margin-bottom: 2px;
  }

  .history-date {
    font-size: 12px;
    color: var(--text-secondary);
  }

  .history-apy {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .actions {
    margin-top: 32px;
    display: flex;
    gap: 12px;
  }

  .webview-fullscreen {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 80px; /* Leave space for bottom navigation */
    width: 100%;
    height: calc(100vh - 80px);
    z-index: 1;
    background: var(--background-primary);
  }
</style>
