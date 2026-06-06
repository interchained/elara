<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';
  import { Crown, Check, Zap, Shield, Star, ArrowLeft, TrendingUp } from 'lucide-svelte';
  import { WalletStorageService } from '../utils/walletStorage';
  import { SUBSCRIPTION_PRICING } from '../utils/constants';
  import { haptics } from '../utils/haptics';
  import { toastStore } from '../stores/toastStore';
  import { calculatePremiumSavings, calculateBreakEven } from '../utils/fees';
  import { revenueCatService } from '../services/revenuecat';

  export let onBack: () => void = () => {};

  let isPremium = false;
  let subscriptionType: 'monthly' | 'annual' | undefined;
  let subscriptionExpiry: number | undefined;
  let loading = true;
  let purchasing = false;

  // Savings calculations
  let monthlyBTCSavings = 0;
  let monthlyITCSavings = 0;
  let btcBreakEven = 0;
  let itcBreakEven = 0;
  let monthlyPackage: any = null;
  let annualPackage: any = null;

  onMount(async () => {
    await initializeRevenueCat();
    await loadPremiumStatus();
    await loadOfferings();
    calculateSavings();
  });

  async function initializeRevenueCat() {
    try {
      const activeWallet = await WalletStorageService.getActiveWallet();
      await revenueCatService.initialize(activeWallet?.name || 'anonymous');
      console.log('✅ RevenueCat initialized');
    } catch (error) {
      console.error('❌ RevenueCat init failed:', error);
      toastStore.error('Subscription service unavailable');
    }
  }

  async function loadOfferings() {
    try {
      const offerings = await revenueCatService.getOfferings();
      if (!offerings) {
        console.warn('⚠️ No offerings available');
        return;
      }

      console.log('📦 Loaded offerings:', offerings);

      // Get current offering
      const currentOffering = offerings.current || offerings.all?.[Object.keys(offerings.all)[0]];
      if (!currentOffering) {
        console.warn('⚠️ No current offering found');
        return;
      }

      // Find monthly and annual packages
      const packages = currentOffering.availablePackages || [];
      
      monthlyPackage = packages.find((pkg: any) => 
        pkg.identifier?.toLowerCase().includes('monthly') || 
        pkg.packageType === 'MONTHLY'
      );
      
      annualPackage = packages.find((pkg: any) => 
        pkg.identifier?.toLowerCase().includes('annual') || 
        pkg.identifier?.toLowerCase().includes('yearly') ||
        pkg.packageType === 'ANNUAL'
      );

      console.log('📦 Monthly package:', monthlyPackage);
      console.log('📦 Annual package:', annualPackage);
      
    } catch (error) {
      console.error('❌ Failed to load offerings:', error);
    }
  }

  async function loadPremiumStatus() {
    loading = true;
    isPremium = await WalletStorageService.isPremiumActive();
    const details = await WalletStorageService.getPremiumDetails();
    subscriptionType = details?.subscriptionType;
    subscriptionExpiry = details?.subscriptionExpiry;
    loading = false;
    console.log('💎 Premium status loaded:', { isPremium, subscriptionType, subscriptionExpiry });
  }

  function calculateSavings() {
    // Example: User sends $500 BTC per month
    monthlyBTCSavings = calculatePremiumSavings(500, 'BTC');
    // Example: User sends $200 ITC per month
    monthlyITCSavings = calculatePremiumSavings(200, 'ITC');
    
    // Calculate break-even amounts
    btcBreakEven = calculateBreakEven('BTC', SUBSCRIPTION_PRICING.MONTHLY);
    itcBreakEven = calculateBreakEven('ITC', SUBSCRIPTION_PRICING.MONTHLY);
  }

  function formatExpiryDate(timestamp: number): string {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric' 
    });
  }

  async function handleSubscribe(plan: 'monthly' | 'annual') {
    purchasing = true;
    haptics.medium();
    
    try {
      const selectedPackage = plan === 'monthly' ? monthlyPackage : annualPackage;
      
      if (!selectedPackage) {
        toastStore.error('Subscription package not available. Please try again later.');
        console.error('❌ No package found for plan:', plan);
        return;
      }

      console.log('💳 Starting purchase for:', plan, selectedPackage);
      toastStore.info('Opening Google Play...');

      const result = await revenueCatService.purchasePackage(selectedPackage);
      
      if (result.success) {
        toastStore.success('🎉 Premium activated! Enjoy zero fees!');
        await loadPremiumStatus();
        haptics.success();
      } else if (result.error === 'cancelled') {
        toastStore.info('Purchase cancelled');
      } else {
        toastStore.error(`Purchase failed: ${result.error || 'Unknown error'}`);
      }
      
    } catch (error: any) {
      console.error('❌ Purchase error:', error);
      toastStore.error(error.message || 'Purchase failed. Please try again.');
    } finally {
      purchasing = false;
    }
  }

  async function handleManageSubscription() {
    haptics.light();
    try {
      toastStore.info('Opening Google Play Subscriptions...');
      await revenueCatService.openManageSubscriptions();
    } catch (error) {
      console.error('❌ Failed to open subscriptions:', error);
      toastStore.error('Failed to open subscription management');
    }
  }

  async function handleRestorePurchases() {
    purchasing = true;
    haptics.medium();
    
    try {
      toastStore.info('Restoring purchases...');
      const result = await revenueCatService.restorePurchases();
      
      if (result.success) {
        await loadPremiumStatus();
        toastStore.success('Purchases restored successfully!');
      } else {
        toastStore.info('No previous purchases found');
      }
    } catch (error) {
      console.error('❌ Restore failed:', error);
      toastStore.error('Failed to restore purchases');
    } finally {
      purchasing = false;
    }
  }
</script>

<div class="premium-screen" in:fade={{ duration: 300 }} data-testid="screen-premium">
  <HoneycombBackground />

  <div class="premium-content">
    <!-- Header -->
    <div class="header">
      <button class="back-btn" on:click={onBack} data-testid="button-back">
        <ArrowLeft size={24} strokeWidth={2.5} />
      </button>
      <h1 class="title">
        <Crown size={28} strokeWidth={2.5} class="crown-icon" />
        Premium
      </h1>
      <div class="spacer"></div>
    </div>

    {#if loading}
      <Card glass={true} padding="lg">
        <div class="loading">Loading premium status...</div>
      </Card>
    {:else if isPremium}
      <!-- Active Premium Status -->
      <div class="premium-active-banner" in:fly={{ y: -20, duration: 400 }}>
        <div class="banner-glow"></div>
        <div class="banner-content">
          <div class="banner-icon">
            <Crown size={48} strokeWidth={2.5} />
          </div>
          <div class="banner-text">
            <h2 class="banner-title">Premium Active</h2>
            <p class="banner-subtitle">
              {subscriptionType === 'annual' ? 'Annual Plan' : 'Monthly Plan'}
              {#if subscriptionExpiry}
                • Renews {formatExpiryDate(subscriptionExpiry)}
              {/if}
            </p>
          </div>
        </div>
      </div>

      <!-- Active Benefits -->
      <Card glass={true} padding="lg">
        <h3 class="section-title">Active Benefits</h3>
        <div class="benefits-grid">
          <div class="benefit-item active">
            <div class="benefit-icon">
              <Zap size={24} strokeWidth={2.5} />
            </div>
            <div class="benefit-text">
              <div class="benefit-title">Zero Transaction Fees</div>
              <div class="benefit-desc">100% to recipient on all transfers</div>
            </div>
          </div>
          <div class="benefit-item active">
            <div class="benefit-icon">
              <Shield size={24} strokeWidth={2.5} />
            </div>
            <div class="benefit-text">
              <div class="benefit-title">Priority Support</div>
              <div class="benefit-desc">Faster response times</div>
            </div>
          </div>
          <div class="benefit-item active">
            <div class="benefit-icon">
              <Star size={24} strokeWidth={2.5} />
            </div>
            <div class="benefit-text">
              <div class="benefit-title">Exclusive Features</div>
              <div class="benefit-desc">Early access to new releases</div>
            </div>
          </div>
          <div class="benefit-item active">
            <div class="benefit-icon">
              <TrendingUp size={24} strokeWidth={2.5} />
            </div>
            <div class="benefit-text">
              <div class="benefit-title">Advanced Analytics</div>
              <div class="benefit-desc">Enhanced insights (coming soon)</div>
            </div>
          </div>
        </div>
      </Card>

      <Button
        variant="secondary"
        size="lg"
        fullWidth={true}
        on:click={handleManageSubscription}
        data-testid="button-manage-subscription"
      >
        Manage Subscription
      </Button>

      <Button
        variant="ghost"
        size="md"
        fullWidth={true}
        disabled={purchasing}
        on:click={handleRestorePurchases}
        data-testid="button-restore-purchases"
      >
        {purchasing ? 'Restoring...' : 'Restore Purchases'}
      </Button>

    {:else}
      <!-- Free Tier - Upgrade to Premium -->
      <Card glass={true} padding="lg">
        <div class="upgrade-header">
          <Crown size={64} strokeWidth={2} class="upgrade-crown" />
          <h2 class="upgrade-title">Upgrade to Premium</h2>
          <p class="upgrade-subtitle">Zero fees. Maximum value. Banking-grade experience.</p>
        </div>
      </Card>

      <!-- Plan Comparison -->
      <div class="plans-section">
        <h3 class="section-title">Choose Your Plan</h3>
        
        <!-- Monthly Plan -->
        <Card glass={true} padding="lg" class="plan-card">
          <div class="plan-header">
            <div class="plan-name">Monthly</div>
            <div class="plan-price">
              <span class="price-amount">${SUBSCRIPTION_PRICING.MONTHLY}</span>
              <span class="price-period">/month</span>
            </div>
          </div>
          <div class="plan-features">
            <div class="feature-item">
              <Check size={20} strokeWidth={3} />
              <span>Zero transaction fees</span>
            </div>
            <div class="feature-item">
              <Check size={20} strokeWidth={3} />
              <span>Priority support</span>
            </div>
            <div class="feature-item">
              <Check size={20} strokeWidth={3} />
              <span>Premium badge</span>
            </div>
            <div class="feature-item">
              <Check size={20} strokeWidth={3} />
              <span>Cancel anytime</span>
            </div>
          </div>
          <Button
            variant="secondary"
            size="lg"
            fullWidth={true}
            disabled={purchasing}
            on:click={() => handleSubscribe('monthly')}
            data-testid="button-subscribe-monthly"
          >
            {purchasing ? 'Processing...' : 'Subscribe Monthly'}
          </Button>
        </Card>

        <!-- Annual Plan -->
        <Card glass={true} padding="lg" class="plan-card annual">
          <div class="savings-badge">Save 24%</div>
          <div class="plan-header">
            <div class="plan-name">Annual</div>
            <div class="plan-price">
              <span class="price-amount">${SUBSCRIPTION_PRICING.ANNUAL}</span>
              <span class="price-period">/year</span>
            </div>
            <div class="plan-equivalent">Only ${SUBSCRIPTION_PRICING.ANNUAL_MONTHLY_EQUIVALENT}/month</div>
          </div>
          <div class="plan-features">
            <div class="feature-item">
              <Check size={20} strokeWidth={3} />
              <span>Everything in Monthly</span>
            </div>
            <div class="feature-item highlighted">
              <Star size={20} strokeWidth={3} />
              <span>Save ${SUBSCRIPTION_PRICING.ANNUAL_SAVINGS} per year</span>
            </div>
            <div class="feature-item highlighted">
              <Star size={20} strokeWidth={3} />
              <span>Best value</span>
            </div>
          </div>
          <Button
            variant="primary"
            size="lg"
            fullWidth={true}
            disabled={purchasing}
            on:click={() => handleSubscribe('annual')}
            data-testid="button-subscribe-annual"
          >
            {purchasing ? 'Processing...' : 'Subscribe Annual'}
          </Button>
        </Card>
      </div>

      <!-- Value Proposition -->
      <Card glass={true} padding="lg">
        <h3 class="section-title">Why Premium Pays For Itself</h3>
        <div class="value-props">
          <div class="value-prop">
            <div class="value-label">Break-even for BTC users:</div>
            <div class="value-amount">Send ${btcBreakEven.toFixed(0)} per month</div>
          </div>
          <div class="value-prop">
            <div class="value-label">Break-even for ITC users:</div>
            <div class="value-amount">Send ${itcBreakEven.toFixed(0)} per month</div>
          </div>
          <div class="value-note">
            💡 Frequent traders save hundreds per year with Premium!
          </div>
        </div>
      </Card>

      <!-- FAQ -->
      <Card glass={true} padding="lg">
        <h3 class="section-title">Frequently Asked Questions</h3>
        <div class="faq-list">
          <div class="faq-item">
            <div class="faq-question">How do I cancel?</div>
            <div class="faq-answer">Cancel anytime via Google Play. You'll retain premium benefits until your current billing period ends.</div>
          </div>
          <div class="faq-item">
            <div class="faq-question">What happens after cancellation?</div>
            <div class="faq-answer">Transaction fees (BTC 1.5%, ITC 5.25%) will resume on your next transaction.</div>
          </div>
          <div class="faq-item">
            <div class="faq-question">Are network fees included?</div>
            <div class="faq-answer">No. Network fees (miner/validator fees) are always separate and required for blockchain transactions.</div>
          </div>
        </div>
      </Card>
    {/if}
  </div>
</div>

<style>
  .premium-screen {
    position: relative;
    min-height: 100vh;
    background: #0A0A0F;
    overflow-y: auto;
    padding-bottom: 40px;
  }

  .premium-content {
    position: relative;
    padding: 24px;
    max-width: 600px;
    margin: 0 auto;
    z-index: 1;
  }

  /* ========== HEADER ========== */
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 24px;
  }

  .back-btn {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: var(--text-primary);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .back-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    transform: translateX(-2px);
  }

  .title {
    font-size: 28px;
    font-weight: 800;
    color: var(--text-primary);
    display: flex;
    align-items: center;
    gap: 12px;
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin: 0;
  }

  .crown-icon {
    color: #FFD700;
    filter: drop-shadow(0 0 8px rgba(255, 215, 0, 0.4));
  }

  .spacer {
    width: 48px;
  }

  /* ========== PREMIUM ACTIVE BANNER ========== */
  .premium-active-banner {
    position: relative;
    padding: 32px 24px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.15), rgba(255, 165, 0, 0.1));
    border: 2px solid rgba(255, 215, 0, 0.3);
    border-radius: 24px;
    margin-bottom: 24px;
    overflow: hidden;
  }

  .banner-glow {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: radial-gradient(circle at top right, rgba(255, 215, 0, 0.2), transparent 60%);
    pointer-events: none;
  }

  .banner-content {
    position: relative;
    display: flex;
    align-items: center;
    gap: 20px;
  }

  .banner-icon {
    color: #FFD700;
    filter: drop-shadow(0 0 12px rgba(255, 215, 0, 0.5));
  }

  .banner-text {
    flex: 1;
  }

  .banner-title {
    font-size: 24px;
    font-weight: 800;
    color: #FFD700;
    margin: 0 0 4px 0;
    text-shadow: 0 0 20px rgba(255, 215, 0, 0.3);
  }

  .banner-subtitle {
    font-size: 14px;
    color: rgba(255, 215, 0, 0.8);
    margin: 0;
  }

  /* ========== UPGRADE HEADER ========== */
  .upgrade-header {
    text-align: center;
    padding: 16px 0;
  }

  .upgrade-crown {
    color: #FFD700;
    margin: 0 auto 16px;
    filter: drop-shadow(0 0 16px rgba(255, 215, 0, 0.4));
    animation: float 3s ease-in-out infinite;
  }

  @keyframes float {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-10px); }
  }

  .upgrade-title {
    font-size: 26px;
    font-weight: 800;
    color: var(--text-primary);
    margin: 0 0 8px 0;
  }

  .upgrade-subtitle {
    font-size: 15px;
    color: var(--text-secondary);
    margin: 0;
    line-height: 1.5;
  }

  /* ========== SECTION TITLES ========== */
  .section-title {
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 16px 0;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  /* ========== BENEFITS GRID ========== */
  .benefits-grid {
    display: grid;
    gap: 16px;
  }

  .benefit-item {
    display: flex;
    align-items: flex-start;
    gap: 16px;
    padding: 16px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 16px;
    transition: all 0.3s ease;
  }

  .benefit-item.active {
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.08), rgba(255, 165, 0, 0.05));
    border-color: rgba(255, 215, 0, 0.2);
  }

  .benefit-icon {
    color: var(--text-secondary);
    flex-shrink: 0;
  }

  .benefit-item.active .benefit-icon {
    color: #FFD700;
  }

  .benefit-text {
    flex: 1;
  }

  .benefit-title {
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 4px;
  }

  .benefit-desc {
    font-size: 13px;
    color: var(--text-secondary);
  }

  /* ========== PLANS SECTION ========== */
  .plans-section {
    margin-bottom: 24px;
  }

  .plan-card {
    margin-bottom: 16px;
    position: relative;
  }

  .plan-card.annual {
    border: 2px solid rgba(255, 215, 0, 0.3);
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.05), rgba(255, 165, 0, 0.03));
  }

  .savings-badge {
    position: absolute;
    top: -12px;
    right: 24px;
    padding: 6px 16px;
    background: linear-gradient(135deg, #FFD700, #FFA500);
    border-radius: 20px;
    font-size: 12px;
    font-weight: 800;
    color: #000;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    box-shadow: 0 4px 12px rgba(255, 215, 0, 0.4);
  }

  .plan-header {
    margin-bottom: 20px;
  }

  .plan-name {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 8px;
  }

  .plan-price {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .price-amount {
    font-size: 42px;
    font-weight: 900;
    color: var(--text-primary);
    line-height: 1;
  }

  .price-period {
    font-size: 16px;
    color: var(--text-secondary);
  }

  .plan-equivalent {
    font-size: 13px;
    color: rgba(255, 215, 0, 0.8);
    margin-top: 4px;
  }

  .plan-features {
    margin-bottom: 24px;
  }

  .feature-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 0;
    font-size: 14px;
    color: var(--text-primary);
  }

  .feature-item :global(svg) {
    color: var(--accent);
    flex-shrink: 0;
  }

  .feature-item.highlighted {
    color: #FFD700;
  }

  .feature-item.highlighted :global(svg) {
    color: #FFD700;
  }

  /* ========== VALUE PROPS ========== */
  .value-props {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .value-prop {
    padding: 16px;
    background: rgba(0, 240, 255, 0.05);
    border: 1px solid rgba(0, 240, 255, 0.2);
    border-radius: 12px;
  }

  .value-label {
    font-size: 13px;
    color: var(--text-secondary);
    margin-bottom: 6px;
  }

  .value-amount {
    font-size: 18px;
    font-weight: 700;
    color: var(--accent);
  }

  .value-note {
    font-size: 13px;
    color: rgba(255, 215, 0, 0.8);
    text-align: center;
    padding: 12px;
    background: rgba(255, 215, 0, 0.05);
    border-radius: 8px;
  }

  /* ========== FAQ ========== */
  .faq-list {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .faq-item {
  }

  .faq-question {
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 8px;
  }

  .faq-answer {
    font-size: 14px;
    color: var(--text-secondary);
    line-height: 1.6;
  }

  /* ========== LOADING ========== */
  .loading {
    text-align: center;
    padding: 24px;
    color: var(--text-secondary);
  }
</style>
