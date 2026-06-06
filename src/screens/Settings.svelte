<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import { toastStore } from '../stores/toastStore';
  import { Save, X, LogOut, ShieldCheck, Crown } from 'lucide-svelte';
  import { WalletStorageService } from '../utils/walletStorage';
  import { PasskeyService } from '../utils/passkey';
  import type { BiometryStatus } from '../utils/passkey';
  import { NotificationService } from '../services/notificationService';
  import type { PriceAlertConfig } from '../services/notificationService';

  export let onNavigate: (screen: string, data?: any) => void;
  export let onLogout: () => void;

  let currency = 'USD';
  let theme = 'dark';
  let btcElectrumServer = 'electrum.blockstream.info:50002';
  let itcElectrumServer = 'rx.interchained.org:50002';
  let showCustomBtcServer = false;
  let showCustomItcServer = false;
  let customBtcServer = '';
  let customItcServer = '';
  let isPremium = false;
  let reduceMotion = localStorage.getItem('elara_reduce_motion') === 'true';

  let biometricAvailable = false;
  let biometricEnabled = false;
  let biometricLoading = false;
  let biometryName = 'Biometrics';
  let biometricStatus: BiometryStatus | null = null;

  let notificationsEnabled = NotificationService.isEnabled();
  let alertConfig: PriceAlertConfig = NotificationService.getAlertConfig();
  let btcAboveStr = alertConfig.btcAbove ? String(alertConfig.btcAbove) : '';
  let btcBelowStr = alertConfig.btcBelow ? String(alertConfig.btcBelow) : '';
  let itcAboveStr = alertConfig.itcAbove ? String(alertConfig.itcAbove) : '';
  let itcBelowStr = alertConfig.itcBelow ? String(alertConfig.itcBelow) : '';

  function toggleNotifications() {
    NotificationService.setEnabled(notificationsEnabled);
    if (notificationsEnabled) {
      NotificationService.initialize();
    }
    toastStore.success(notificationsEnabled ? 'Notifications enabled' : 'Notifications disabled');
  }

  function savePriceAlerts() {
    const oldConfig = alertConfig;
    const newBtcAbove = btcAboveStr ? parseFloat(btcAboveStr) : null;
    const newBtcBelow = btcBelowStr ? parseFloat(btcBelowStr) : null;
    const newItcAbove = itcAboveStr ? parseFloat(itcAboveStr) : null;
    const newItcBelow = itcBelowStr ? parseFloat(itcBelowStr) : null;

    const fired = { ...oldConfig.firedAlerts };
    if (newBtcAbove !== oldConfig.btcAbove) delete fired['BTC_above'];
    if (newBtcBelow !== oldConfig.btcBelow) delete fired['BTC_below'];
    if (newItcAbove !== oldConfig.itcAbove) delete fired['ITC_above'];
    if (newItcBelow !== oldConfig.itcBelow) delete fired['ITC_below'];

    alertConfig.btcAbove = newBtcAbove;
    alertConfig.btcBelow = newBtcBelow;
    alertConfig.itcAbove = newItcAbove;
    alertConfig.itcBelow = newItcBelow;
    alertConfig.enabled = notificationsEnabled;
    alertConfig.firedAlerts = fired;
    NotificationService.saveAlertConfig(alertConfig);
    toastStore.success('Price alerts saved');
  }

  function handleReduceMotion() {
    localStorage.setItem('elara_reduce_motion', String(reduceMotion));
    if (reduceMotion) {
      document.body.classList.add('reduce-motion');
    } else {
      document.body.classList.remove('reduce-motion');
    }
    toastStore.success(reduceMotion ? 'Motion reduced' : 'Motion restored');
  }

  const currencies = [
    { code: 'USD', name: 'US Dollar' },
    { code: 'EUR', name: 'Euro' },
    { code: 'GBP', name: 'British Pound' },
    { code: 'JPY', name: 'Japanese Yen' }
  ];

  function handleBtcElectrumChange() {
    showCustomBtcServer = btcElectrumServer === 'custom';
    if (!showCustomBtcServer && btcElectrumServer) {
      localStorage.setItem('btc_electrum_server', btcElectrumServer);
      toastStore.success('Bitcoin server updated');
    }
  }

  function handleItcElectrumChange() {
    showCustomItcServer = itcElectrumServer === 'custom';
    if (!showCustomItcServer && itcElectrumServer) {
      localStorage.setItem('itc_electrum_server', itcElectrumServer);
      toastStore.success('Interchained server updated');
    }
  }

  function saveCustomBtcServer() {
    if (customBtcServer) {
      localStorage.setItem('btc_electrum_server', customBtcServer);
      btcElectrumServer = customBtcServer;
      showCustomBtcServer = false;
      toastStore.success('Custom Bitcoin server saved');
    }
  }

  function saveCustomItcServer() {
    if (customItcServer) {
      localStorage.setItem('itc_electrum_server', customItcServer);
      itcElectrumServer = customItcServer;
      showCustomItcServer = false;
      toastStore.success('Custom Interchained server saved');
    }
  }

  function handleAbout() {
    toastStore.info('Elara Wallet v11.12.13 - Premium Cryptocurrency Wallet');
  }

  function handleLogout() {
    onLogout();
  }

  async function toggleBiometrics() {
    if (biometricLoading) return;
    biometricLoading = true;
    try {
      if (biometricEnabled) {
        PasskeyService.disablePasskey();
        biometricEnabled = false;
        toastStore.success('Biometric unlock disabled');
      } else {
        if (!biometricAvailable) {
          toastStore.error('Biometrics not available on this device');
          return;
        }
        await PasskeyService.registerPasskey('elara_user');
        biometricEnabled = PasskeyService.isPasskeyEnabled();
        if (biometricEnabled) {
          toastStore.success('Biometric unlock enabled! 🎉');
        }
      }
    } catch (err: any) {
      toastStore.error(err?.message || 'Biometric setup failed');
    } finally {
      biometricLoading = false;
    }
  }

  onMount(async () => {
    const savedBtcServer = localStorage.getItem('btc_electrum_server');
    if (savedBtcServer) btcElectrumServer = savedBtcServer;
    
    const savedItcServer = localStorage.getItem('itc_electrum_server');
    if (savedItcServer) itcElectrumServer = savedItcServer;
    
    isPremium = await WalletStorageService.isPremiumActive();
    biometricStatus = await PasskeyService.getBiometryStatus();
    biometricAvailable = biometricStatus.available;
    biometricEnabled = PasskeyService.isPasskeyEnabled();
    const name = await PasskeyService.getBiometryName();
    if (name) biometryName = name;
  });
</script>

<div class="settings-container">
  <header class="header">
    <button class="back-button" on:click={() => onNavigate('dashboard')} aria-label="Back to dashboard" data-testid="button-back">
      <span class="back-icon">←</span>
    </button>
    <h1 class="title">Settings</h1>
    <div class="header-spacer"></div>
  </header>

  <!-- General -->
  <div class="section">
    <h3 class="section-title">General</h3>
    
    <Card glass={true} padding="sm">
      <div class="setting-row">
        <div class="setting-icon">💱</div>
        <div class="setting-info">
          <div class="setting-label">Currency</div>
          <div class="setting-desc">{currency}</div>
        </div>
        <select class="setting-select" bind:value={currency} data-testid="select-currency">
          {#each currencies as curr}
            <option value={curr.code}>{curr.code} - {curr.name}</option>
          {/each}
        </select>
      </div>
    </Card>

    <!-- DISABLED: Language setting
    <Card glass={true} padding="sm">
      <div class="setting-row">
        <div class="setting-icon">🌐</div>
        <div class="setting-info">
          <div class="setting-label">Language</div>
          <div class="setting-desc">English</div>
        </div>
        <select class="setting-select" disabled data-testid="select-language">
          <option value="English">English</option>
        </select>
      </div>
    </Card>
    -->

  </div>

  <!-- Price Alerts -->
  <div class="section">
    <h3 class="section-title">Price Alerts</h3>

    <Card glass={true} padding="sm">
      <div class="setting-row">
        <div class="setting-icon">🔔</div>
        <div class="setting-info">
          <div class="setting-label">Enable Notifications</div>
          <div class="setting-desc">{notificationsEnabled ? 'Alerts active' : 'Alerts paused'}</div>
        </div>
        <label class="toggle">
          <input type="checkbox" bind:checked={notificationsEnabled} on:change={toggleNotifications} data-testid="toggle-notifications" />
          <span class="toggle-slider"></span>
        </label>
      </div>
    </Card>

    {#if notificationsEnabled}
      <Card glass={true} padding="sm">
        <div class="alert-coin-header">
          <span class="alert-coin-icon">₿</span>
          <span class="alert-coin-label">Bitcoin (BTC)</span>
        </div>
        <div class="alert-inputs">
          <div class="alert-field">
            <label class="alert-field-label" for="btc-above">Alert above</label>
            <div class="alert-input-wrap">
              <span class="alert-currency">$</span>
              <input id="btc-above" type="number" class="alert-input" placeholder="e.g. 100000" bind:value={btcAboveStr} on:change={savePriceAlerts} data-testid="input-btc-above" />
            </div>
          </div>
          <div class="alert-field">
            <label class="alert-field-label" for="btc-below">Alert below</label>
            <div class="alert-input-wrap">
              <span class="alert-currency">$</span>
              <input id="btc-below" type="number" class="alert-input" placeholder="e.g. 90000" bind:value={btcBelowStr} on:change={savePriceAlerts} data-testid="input-btc-below" />
            </div>
          </div>
        </div>
      </Card>

      <Card glass={true} padding="sm">
        <div class="alert-coin-header">
          <span class="alert-coin-icon">⛓️</span>
          <span class="alert-coin-label">Interchained (ITC)</span>
        </div>
        <div class="alert-inputs">
          <div class="alert-field">
            <label class="alert-field-label" for="itc-above">Alert above</label>
            <div class="alert-input-wrap">
              <span class="alert-currency">$</span>
              <input id="itc-above" type="number" step="0.0001" class="alert-input" placeholder="e.g. 0.05" bind:value={itcAboveStr} on:change={savePriceAlerts} data-testid="input-itc-above" />
            </div>
          </div>
          <div class="alert-field">
            <label class="alert-field-label" for="itc-below">Alert below</label>
            <div class="alert-input-wrap">
              <span class="alert-currency">$</span>
              <input id="itc-below" type="number" step="0.0001" class="alert-input" placeholder="e.g. 0.005" bind:value={itcBelowStr} on:change={savePriceAlerts} data-testid="input-itc-below" />
            </div>
          </div>
        </div>
      </Card>
    {/if}
  </div>

    <Card glass={true} padding="sm">
      <div class="setting-row">
        <div class="setting-icon">⚡</div>
        <div class="setting-info">
          <div class="setting-label">Reduce Motion</div>
          <div class="setting-desc">Disable animations &amp; transitions</div>
        </div>
        <label class="toggle">
          <input type="checkbox" bind:checked={reduceMotion} on:change={handleReduceMotion} data-testid="toggle-reduce-motion" />
          <span class="toggle-slider"></span>
        </label>
      </div>
    </Card>

  <!-- Premium -->
  <div class="section">
    <h3 class="section-title">Premium</h3>
    
    <Card glass={true} padding="sm" clickable={true} on:click={() => onNavigate('premium')}>
      <div class="setting-row premium-row" data-testid="button-premium">
        <div class="setting-icon premium-icon">
          <Crown size={20} strokeWidth={2.5} />
        </div>
        <div class="setting-info">
          <div class="setting-label premium-label">
            {isPremium ? 'Premium Active' : 'Upgrade to Premium'}
          </div>
          <div class="setting-desc">
            {isPremium ? 'Zero fees on all transactions' : 'Unlock zero fees for $0.99/month'}
          </div>
        </div>
        <div class="setting-arrow">→</div>
      </div>
    </Card>
  </div>

  <!-- Network -->
  <div class="section">
    <h3 class="section-title">Network</h3>
    
    <Card glass={true} padding="sm">
      <div class="setting-row">
        <div class="setting-icon">🌍</div>
        <div class="setting-info">
          <div class="setting-label">Network</div>
          <div class="setting-desc">Mainnet</div>
        </div>
      </div>
    </Card>

    <!-- BTC Electrum Server -->
    <Card glass={true} padding="sm">
      <div class="setting-row">
        <div class="setting-icon">₿</div>
        <div class="setting-info">
          <div class="setting-label">Bitcoin (BTC) Server</div>
          <div class="setting-desc electrum-desc">{btcElectrumServer === 'custom' ? 'Custom' : btcElectrumServer}</div>
        </div>
      </div>
      <select 
        class="setting-select electrum-select" 
        bind:value={btcElectrumServer} 
        on:change={handleBtcElectrumChange}
        data-testid="select-btc-electrum-server"
      >
        <option value="electrum.blockstream.info:50002">Blockstream (Default)</option>
        <option value="electrum.emzy.de:50002">Emzy</option>
        <option value="fortress.qtornado.com:443">Fortress</option>
        <option value="bitcoin.aranguren.org:50002">Aranguren</option>
        <option value="custom">Custom Server...</option>
      </select>
      
      {#if showCustomBtcServer}
        <div class="custom-server-input">
          <input 
            type="text" 
            class="custom-input"
            placeholder="server.example.com:50002"
            bind:value={customBtcServer}
            data-testid="input-custom-btc-server"
          />
          <div class="custom-actions">
            <Button 
              variant="primary" 
              size="sm" 
              icon={Save}
              on:click={saveCustomBtcServer}
              data-testid="button-save-btc-server"
            >
              Save
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              icon={X}
              on:click={() => { showCustomBtcServer = false; btcElectrumServer = localStorage.getItem('btc_electrum_server') || 'electrum.blockstream.info:50002'; }}
              data-testid="button-cancel-btc-server"
            >
              Cancel
            </Button>
          </div>
        </div>
      {/if}
    </Card>

    <!-- ITC Electrum Server -->
    <Card glass={true} padding="sm">
      <div class="setting-row">
        <div class="setting-icon">⛓️</div>
        <div class="setting-info">
          <div class="setting-label">Interchained (ITC) Server</div>
          <div class="setting-desc electrum-desc">{itcElectrumServer === 'custom' ? 'Custom' : itcElectrumServer}</div>
        </div>
      </div>
      <select 
        class="setting-select electrum-select" 
        bind:value={itcElectrumServer} 
        on:change={handleItcElectrumChange}
        data-testid="select-itc-electrum-server"
      >
        <option value="rx.interchained.org:50002">RX Node (Default)</option>
        <option value="rx.interchained.org:50001">RX Node</option>
        <option value="seed.interchained.org:50002">Legacy Seed Node (SSL)</option>
        <option value="seed.interchained.org:50001">Legacy Seed Node</option>
        <option value="custom">Custom Server...</option>
      </select>
      
      {#if showCustomItcServer}
        <div class="custom-server-input">
          <input 
            type="text" 
            class="custom-input"
            placeholder="server.example.com:50002"
            bind:value={customItcServer}
            data-testid="input-custom-itc-server"
          />
          <div class="custom-actions">
            <Button 
              variant="primary" 
              size="sm" 
              icon={Save}
              on:click={saveCustomItcServer}
              data-testid="button-save-itc-server"
            >
              Save
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              icon={X}
              on:click={() => { showCustomItcServer = false; itcElectrumServer = localStorage.getItem('itc_electrum_server') || 'rx.interchained.org:50002'; }}
              data-testid="button-cancel-itc-server"
            >
              Cancel
            </Button>
          </div>
        </div>
      {/if}
    </Card>
  </div>

  <!-- Security -->
  <div class="section">
    <h3 class="section-title">Security</h3>
    
    <Card glass={true} padding="sm" clickable={true} on:click={() => onNavigate('backup')}>
      <div class="setting-row" data-testid="button-backup">
        <div class="setting-icon">🔐</div>
        <div class="setting-info">
          <div class="setting-label">Backup Wallet</div>
          <div class="setting-desc">View and secure your recovery phrase</div>
        </div>
        <div class="setting-arrow">→</div>
      </div>
    </Card>

    <Card glass={true} padding="sm">
      <div class="setting-row" data-testid="row-biometrics">
        <div class="setting-icon">{biometricEnabled ? '🔓' : '👆'}</div>
        <div class="setting-info">
          <div class="setting-label">{biometryName} Unlock</div>
          <div class="setting-desc">
            {#if !biometricAvailable}
              {#if biometricStatus?.error}
                Plugin error: {biometricStatus.error}
              {:else if biometricStatus?.reason}
                {biometricStatus.reason}
              {:else}
                Not available — set up {biometryName} in device Settings first
              {/if}
            {:else if biometricEnabled}
              {biometryName} enabled
            {:else}
              Use {biometryName} to unlock Elara
            {/if}
          </div>
        </div>
        <label class="toggle" class:toggle-disabled={!biometricAvailable || biometricLoading}>
          <input
            type="checkbox"
            checked={biometricEnabled}
            disabled={!biometricAvailable || biometricLoading}
            on:change={toggleBiometrics}
            data-testid="toggle-biometrics"
          />
          <span class="toggle-slider"></span>
        </label>
      </div>
    </Card>
  </div>

  <!-- About -->
  <div class="section">
    <h3 class="section-title">About</h3>
    
    <Card glass={true} padding="sm" clickable={true} on:click={handleAbout}>
      <div class="setting-row" data-testid="button-about">
        <div class="setting-icon">ℹ️</div>
        <div class="setting-info">
          <div class="setting-label">About Elara</div>
          <div class="setting-desc">Version 11.12.13</div>
        </div>
        <div class="setting-arrow">→</div>
      </div>
    </Card>
  </div>

  <!-- Danger Zone -->
  <div class="section">
    <Button 
      variant="danger" 
      size="md" 
      fullWidth={true} 
      icon={LogOut}
      on:click={handleLogout}
      data-testid="button-logout"
    >
      Logout
    </Button>
  </div>
</div>

<style>
  .settings-screen {
    padding: 24px;
    margin: 0 auto;
    min-height: 100vh;
    padding-bottom: 120px;
  }

  .header {
    text-align: center;
    margin-bottom: 32px;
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

  .profile-section {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .profile-avatar {
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(0, 128, 255, 0.2));
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 32px;
  }

  .profile-info {
    flex: 1;
  }

  .profile-name {
    font-size: 18px;
    font-weight: 600;
    color: var(--text-primary);
    margin-bottom: 4px;
  }

  .profile-address {
    font-size: 12px;
    font-family: var(--font-mono);
    color: var(--text-secondary);
  }

  .section {
    margin-bottom: 32px;
  }

  .section-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin: 0 0 12px 0;
  }

  .setting-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 0;
  }

  .setting-icon {
    font-size: 24px;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 12px;
  }

  .setting-info {
    flex: 1;
  }

  .setting-label {
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    margin-bottom: 2px;
  }

  .setting-desc {
    font-size: 13px;
    color: var(--text-secondary);
  }

  .setting-arrow {
    font-size: 20px;
    color: var(--text-secondary);
  }

  .setting-select {
    padding: 8px 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    color: var(--text-primary);
    font-size: 14px;
    cursor: pointer;
  }

  .toggle {
    position: relative;
    display: inline-block;
    width: 50px;
    height: 28px;
  }

  .toggle input {
    opacity: 0;
    width: 0;
    height: 0;
  }

  .toggle-slider {
    position: absolute;
    cursor: pointer;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: rgba(255, 255, 255, 0.1);
    transition: 0.3s;
    border-radius: 28px;
  }

  .toggle-slider:before {
    position: absolute;
    content: "";
    height: 20px;
    width: 20px;
    left: 4px;
    bottom: 4px;
    background-color: white;
    transition: 0.3s;
    border-radius: 50%;
  }

  .toggle input:checked + .toggle-slider {
    background-color: var(--accent);
  }

  .toggle input:checked + .toggle-slider:before {
    transform: translateX(22px);
  }

  .toggle-disabled {
    opacity: 0.4;
    cursor: not-allowed;
    pointer-events: none;
  }

  .electrum-desc {
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .electrum-select {
    width: 100%;
    margin-top: 12px;
  }

  .custom-server-input {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }

  .custom-input {
    width: 100%;
    padding: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 8px;
    color: var(--text-primary);
    font-size: 14px;
    font-family: var(--font-mono);
    margin-bottom: 12px;
  }

  .custom-input:focus {
    outline: none;
    border-color: rgba(255, 215, 0, 0.6);
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.2);
  }

  .custom-actions {
    display: flex;
    gap: 8px;
  }

  /* ========== PREMIUM STYLING ========== */
  .premium-row {
    position: relative;
  }

  .premium-icon {
    color: #FFD700 !important;
    filter: drop-shadow(0 0 6px rgba(255, 215, 0, 0.3));
  }

  .premium-label {
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    font-weight: 700 !important;
  }

  .alert-coin-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
    padding-bottom: 8px;
    border-bottom: 1px solid rgba(255, 215, 0, 0.15);
  }

  .alert-coin-icon {
    font-size: 20px;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 215, 0, 0.1);
    border-radius: 8px;
  }

  .alert-coin-label {
    font-size: 15px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .alert-inputs {
    display: flex;
    gap: 12px;
  }

  .alert-field {
    flex: 1;
  }

  .alert-field-label {
    display: block;
    font-size: 12px;
    color: var(--text-secondary);
    margin-bottom: 6px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .alert-input-wrap {
    display: flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 8px;
    overflow: hidden;
  }

  .alert-currency {
    padding: 8px 0 8px 10px;
    color: #FFD700;
    font-weight: 600;
    font-size: 14px;
  }

  .alert-input {
    flex: 1;
    padding: 8px 10px;
    background: transparent;
    border: none;
    color: var(--text-primary);
    font-size: 14px;
    font-family: var(--font-mono);
    outline: none;
    min-width: 0;
  }

  .alert-input::placeholder {
    color: rgba(255, 255, 255, 0.2);
  }

  .alert-input:focus {
    background: rgba(255, 215, 0, 0.03);
  }
</style>

