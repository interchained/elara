<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import SplashScreen from './screens/SplashScreenV2.svelte';
  import Welcome from './screens/Welcome.svelte';
  import CreateWallet from './screens/CreateWalletHoneycomb.svelte';
  import WalletManager from './screens/WalletManager.svelte';
  import Dashboard from './screens/Dashboard.svelte';
  import StakingDashboard from './screens/StakingDashboard.svelte';
  import Receive from './screens/Receive.svelte';
  import Send from './screens/Send.svelte';
  import Settings from './screens/Settings.svelte';
  import Premium from './screens/Premium.svelte';
  import TransactionHistory from './screens/TransactionHistory.svelte';
  import AssetDetails from './screens/AssetDetails.svelte';
  import BackupWallet from './screens/BackupWallet.svelte';
  import RestoreWallet from './screens/RestoreWallet.svelte';
  import Swap from './screens/Swap.svelte';
  import DAppBrowser from './screens/DAppBrowser.svelte';
  import Malachi from './screens/Malachi.svelte';
  import LockScreen from './screens/LockScreen.svelte';
  import BottomNav from './components/BottomNav.svelte';
  import FloatingOrb from './components/FloatingOrb.svelte';
  import ToastContainer from './components/ToastContainer.svelte';
  import { WalletStorageService } from './utils/walletStorage';
  import { sessionStore } from './stores/sessionStore';
  import { NotificationService } from './services/notificationService';
  import './styles/accessibility.css';

  let showSplash = true;
  let currentScreen = 'welcome';
  let hasWallet = false;
  let selectedAsset: any = null;
  let isLocked = false;
  let hasPin = false;
  let userPin = '';
  let navigationData: any = null;

  $: showBottomNav = hasPin && !isLocked && (
    (!hasWallet && currentScreen === 'welcome') ||
    (hasWallet && !['asset-details','backup','wallet-manager','create','restore'].includes(currentScreen))
  );

  async function navigateTo(screen: string, data?: any) {
    // Block watch-only wallets from send/swap/staking screens
    const activeWallet = await WalletStorageService.getActiveWallet();
    if (activeWallet?.watchOnly && ['send', 'swap', 'staking'].includes(screen)) {
      console.warn('⚠️ Watch-only wallet cannot access ' + screen + ' screen');
      return; // Silently block navigation
    }

    navigationData = data || null;
    currentScreen = screen;
    requestAnimationFrame(() => {
      document.getElementById('app-scroll')?.scrollTo({ top: 0, behavior: 'instant' });
    });
  }

  async function handleWalletCreated() {
    hasWallet = true;
    
    // 🔓 CRITICAL: Unlock session with PIN so auto-sync works immediately!
    const pin = localStorage.getItem('elara_pin') || userPin;
    if (pin) {
      sessionStore.unlock(pin);
      console.log('✅ Session unlocked after wallet creation/restore');
    }
    
    // Navigate to wallet manager to let user choose wallet
    currentScreen = 'wallet-manager';
  }

  async function handlePinSetup(pin?: string) {
    if (pin) {
      userPin = pin;
      // Store PIN securely in BOTH places for compatibility
      localStorage.setItem('elara_pin', pin);
      
      // CRITICAL: Also store in SecureStorage for Send screen
      const { SecureStorage } = await import('./utils/secureStorage');
      await SecureStorage.set('user_pin', pin);
      console.log('✅ PIN stored in both localStorage and SecureStorage');
      
      // Store PIN in session for transaction indexing
      sessionStore.unlock(pin);
    }

    hasPin = true;
    isLocked = false;

    NotificationService.initialize();

    // Check if user has wallets, navigate accordingly
    if (await WalletStorageService.hasWallets()) {
      currentScreen = 'wallet-manager';
    } else {
      currentScreen = 'welcome';
    }
  }

  async function handleUnlock(pin?: string) {
    isLocked = false;

    // Get PIN from parameter or localStorage
    const sessionPin = pin || localStorage.getItem('elara_pin') || '';
    if (sessionPin) {
      userPin = sessionPin;
      // Store PIN in session for transaction indexing
      sessionStore.unlock(sessionPin);
    }

    NotificationService.initialize();

    // Check if user has wallets, navigate accordingly
    if (await WalletStorageService.hasWallets()) {
      currentScreen = 'wallet-manager';
    } else {
      currentScreen = 'welcome';
    }
  }

  async function handleWalletSelected(walletId: string) {
    const selectedWallet = await WalletStorageService.getActiveWallet();
    
    // 👁️ WATCH-ONLY: Skip PIN unlock (no mnemonic/WIF to decrypt)
    if (selectedWallet?.watchOnly) {
      console.log('👁️ Watch-only wallet selected - no PIN unlock needed');
      currentScreen = 'dashboard';
      return;
    }
    
    // 🔓 CRITICAL: Unlock session with PIN so auto-sync works when switching wallets!
    const pin = localStorage.getItem('elara_pin') || userPin;
    if (pin) {
      sessionStore.unlock(pin);
      console.log('✅ Session unlocked after wallet switch');
    }
    
    console.log('✅ Wallet selected:', walletId);
    currentScreen = 'dashboard';
  }

  function handleAssetClick(asset: any) {
    selectedAsset = asset;
    currentScreen = 'asset-details';
  }

  function handleBackFromAsset() {
    selectedAsset = null;
    navigationData = null;
    currentScreen = 'dashboard';
  }

  function handleNavigateFromAsset(screen: string, data?: any) {
    navigationData = data || selectedAsset;
    currentScreen = screen;
  }

  function handleLogout() {
    console.log('🔒 Logout initiated - resetting app state');

    // Reset all app state
    hasWallet = false;
    hasPin = false;
    isLocked = true;
    userPin = '';
    selectedAsset = null;
    navigationData = null;
    
    // Lock session and clear PIN from memory
    sessionStore.lock();

    // Navigate to welcome screen
    currentScreen = 'welcome';

    // Force page reload to clear any lingering state
    setTimeout(() => {
      window.location.reload();
    }, 1000);
  }

  function handleSplashComplete() {
    showSplash = false;
  }

  onMount(async () => {
    // Apply reduce-motion preference immediately
    if (localStorage.getItem('elara_reduce_motion') === 'true') {
      document.body.classList.add('reduce-motion');
    }

    // Android: apply smart reduced-motion default (kills ambient FX, keeps transitions)
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (Capacitor.getPlatform() === 'android') {
        document.body.classList.add('android-motion');
      }
    } catch (_) {}

    console.log('🚀 Elara Wallet - Starting...');
    
    try {
      // DEBUG: Check all storage keys
      const allKeys = await import('@capacitor/preferences').then(m => m.Preferences.keys());
      console.log('🔍 DEBUG - All storage keys:', allKeys.keys);
      
      // DEBUG: Try to get wallet collection
      const collection = await WalletStorageService.getCollection();
      console.log('🔍 DEBUG - Wallet collection:', collection);
      
      if (collection.wallets && collection.wallets.length > 0) {
        console.log(`✅ Found ${collection.wallets.length} wallet(s) in storage!`);
        collection.wallets.forEach((w, i) => {
          console.log(`  Wallet ${i + 1}: ${w.label}`);
          console.log(`    BTC: ${w.btc.address}`);
          console.log(`    ITC: ${w.itc.address}`);
        });
      } else {
        console.log('⚠️ No wallets found in storage');
      }

      // Check for existing PIN in BOTH places for compatibility
      let savedPin = localStorage.getItem('elara_pin');
      
      // CRITICAL: Also check SecureStorage
      if (!savedPin) {
        const { SecureStorage } = await import('./utils/secureStorage');
        savedPin = await SecureStorage.get('user_pin');
        console.log('🔍 DEBUG - Checked SecureStorage for PIN:', !!savedPin);
      }
      
      console.log('🔍 DEBUG - Saved PIN exists:', !!savedPin);
      
      if (savedPin) {
        hasPin = true;
        userPin = savedPin;
        
        // Store PIN in session for transaction indexing
        sessionStore.unlock(savedPin);
        
        // Ensure PIN is in BOTH storages
        localStorage.setItem('elara_pin', savedPin);
        const { SecureStorage } = await import('./utils/secureStorage');
        await SecureStorage.set('user_pin', savedPin);

        // Check if wallets exist
        if (await WalletStorageService.hasWallets()) {
          hasWallet = true;
          isLocked = true;
          const count = await WalletStorageService.getWalletCount();
          console.log(`💼 Found ${count} wallet(s) - showing lock screen`);
        } else {
          console.log('⚠️ PIN exists but no wallets found - showing welcome screen');
        }
      } else {
        console.log('ℹ️ No PIN found - showing PIN setup screen');
      }
    } catch (error) {
      console.error('❌ Error during startup:', error);
    }

    // Add keyboard navigation class
    document.body.classList.add('keyboard-user');

    // Detect if user is using keyboard
    window.addEventListener('keydown', () => {
      document.body.classList.add('keyboard-user');
    });

    window.addEventListener('mousedown', () => {
      document.body.classList.remove('keyboard-user');
    });
  });
</script>

<main class="app-container" role="application" aria-label="Elara Wallet">
  <!-- Rolls-Royce Splash Animation -->
  {#if showSplash}
    <SplashScreen onComplete={handleSplashComplete} />
  {:else}
    <!-- Skip Link for Accessibility -->
    <a href="#main-content" class="skip-link">Skip to main content</a>

    <!-- Mobile Device Frame -->
    <div class="mobile-frame" id="main-content">

      <div class="app-content" id="app-scroll" class:has-bottom-nav={showBottomNav}>
        {#if !hasPin}
        <LockScreen mode="setup" onUnlock={handlePinSetup} />
      {:else if isLocked}
        <LockScreen mode="verify" onUnlock={handleUnlock} />
      {:else if currentScreen === 'welcome'}
        <Welcome 
          onCreateWallet={() => navigateTo('create')}
          onImportWallet={() => navigateTo('restore')}
        />
      {:else if currentScreen === 'create'}
        <CreateWallet 
          pin={userPin}
          onComplete={handleWalletCreated}
        />
      {:else if currentScreen === 'restore'}
        <RestoreWallet 
          onComplete={handleWalletCreated}
          onBack={() => currentScreen = 'welcome'}
        />
      {:else if currentScreen === 'wallet-manager'}
        <WalletManager 
          onSelectWallet={handleWalletSelected}
          onCreateWallet={() => navigateTo('create')}
          onImportWallet={() => navigateTo('restore')}
        />
      {:else}
        {#if currentScreen === 'dashboard'}
          <Dashboard onNavigate={navigateTo} onAssetClick={handleAssetClick} />
        {:else if currentScreen === 'staking'}
          <StakingDashboard />
        {:else if currentScreen === 'dapp'}
          <DAppBrowser onNavigate={navigateTo} />
        {:else if currentScreen === 'send'}
          <Send selectedCoin={navigationData?.symbol || 'BTC'} asset={navigationData} onBack={() => navigateTo('dashboard')} />
        {:else if currentScreen === 'receive'}
          <Receive selectedCoin={navigationData?.symbol || 'BTC'} asset={navigationData} onBack={() => navigateTo('dashboard')} />
        {:else if currentScreen === 'settings'}
          <Settings onNavigate={navigateTo} onLogout={handleLogout} />
        {:else if currentScreen === 'premium'}
          <Premium onBack={() => navigateTo('settings')} />
        {:else if currentScreen === 'history'}
          <TransactionHistory />
        {:else if currentScreen === 'asset-details' && selectedAsset}
          <AssetDetails asset={selectedAsset} onBack={handleBackFromAsset} onNavigate={handleNavigateFromAsset} />
        {:else if currentScreen === 'backup'}
          <BackupWallet onComplete={() => navigateTo('settings')} />
        {:else if currentScreen === 'swap'}
          <Swap asset={navigationData} onBack={() => navigateTo('dashboard')} />
        {/if}
      {/if}
    </div>

    <!-- Malachi: full-screen overlay — outside scroll container -->
    {#if hasPin && !isLocked && currentScreen === 'malachi'}
      <Malachi onBack={() => navigateTo(hasWallet ? 'dashboard' : 'welcome')} />
    {/if}

    <!-- FloatingOrb: outside scroll container so position:fixed works on iOS -->
    {#if hasPin && !isLocked && !showBottomNav && currentScreen !== 'malachi'}
      <FloatingOrb onNavigate={navigateTo} />
    {/if}

    <!-- BottomNav: flex child of mobile-frame — sticks to bottom without position:fixed -->
    {#if showBottomNav}
      <BottomNav {currentScreen} onNavigate={navigateTo} preWallet={!hasWallet && currentScreen === 'welcome'} />
    {/if}

    <!-- Toast Notifications -->
    <ToastContainer />
  </div>
  {/if}
</main>

<style>
  .app-container {
    min-height: 100vh;
    background: #0A0E1A;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0;
  }

  /* Native Mobile Frame - Full Screen */
  .mobile-frame {
    width: 100%;
    height: 100vh;
    background: #0A0E1A;
    position: relative;
    display: flex;
    flex-direction: column;
  }

  /* App Content Area */
  .app-content {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    position: relative;
    padding-top: env(safe-area-inset-top);
    padding-bottom: calc(24px + env(safe-area-inset-bottom));
  }



  /* ─── Reduce Motion (user preference) ─── */
  :global(body.reduce-motion *),
  :global(body.reduce-motion *::before),
  :global(body.reduce-motion *::after) {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }

</style>

