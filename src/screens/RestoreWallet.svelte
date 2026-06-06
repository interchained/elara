<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import Button from '../components/Button.svelte';
  import Card from '../components/Card.svelte';
  import { CryptoService } from '../services/crypto';
  import { EncryptionService } from '../utils/encryption';
  import { WalletStorageService } from '../utils/walletStorage';
  import { toastStore } from '../stores/toastStore';
  import { sessionStore } from '../stores/sessionStore';
  import { RotateCcw } from 'lucide-svelte';

  export let onComplete: () => void;
  export let onBack: (() => void) | undefined = undefined;

  let restoreMethod: 'seed' | 'wif' | 'watch' = 'seed';
  let seedPhrase = '';
  let wifKey = '';
  let watchBtcAddress = '';
  let watchItcAddress = '';
  let restoring = false;
  
  // Multi-path selection state
  let showPathSelection = false;
  let btcPathResults: Array<{ path: string; name: string; utxoCount: number; address: string }> = [];
  let itcPathResults: Array<{ path: string; name: string; balance: number; address: string }> = [];
  let selectedBtcPath: string | null = null;
  let selectedItcPath: string | null = null;
  let normalizedMnemonic = '';

  async function handleRestore() {
    restoring = true;

    try {
      if (restoreMethod === 'seed') {
        await restoreFromSeed();
      } else if (restoreMethod === 'wif') {
        await restoreFromWIF();
      } else if (restoreMethod === 'watch') {
        await restoreWatchOnly();
      }
    } catch (error) {
      console.error('❌ Restore failed:', error);
      toastStore.error(error instanceof Error ? error.message : 'Restore failed');
      restoring = false;
    }
  }

  async function restoreFromSeed() {
    // Normalize whitespace: split by any whitespace, filter empty, join with single spaces
    const words = seedPhrase.trim().toLowerCase().split(/\s+/).filter(w => w);
    normalizedMnemonic = words.join(' ');
    
    if (words.length !== 12 && words.length !== 24) {
      throw new Error('Seed phrase must be 12 or 24 words');
    }

    // Validate seed phrase format
    if (words.some(w => !w || w.length < 3)) {
      throw new Error('Invalid seed phrase format');
    }

    // Get user's PIN for encryption
    const pin = localStorage.getItem('elara_pin') || '';
    if (!pin) {
      throw new Error('PIN not found - please set up PIN first');
    }

    toastStore.info('Scanning all derivation paths... 🔍');

    // SCAN ALL derivation paths for both BTC and ITC
    const { ITCCrypto } = await import('../services/crypto/itc');
    const { BTCCrypto } = await import('../services/crypto/btc');
    
    // Scan all 4 paths for both coins in parallel
    [btcPathResults, itcPathResults] = await Promise.all([
      BTCCrypto.scanAllDerivationPaths(normalizedMnemonic),
      ITCCrypto.scanAllDerivationPaths(normalizedMnemonic)
    ]);
    
    console.log('📊 BTC Path Scan Results:', btcPathResults);
    console.log('📊 ITC Path Scan Results:', itcPathResults);
    console.log('🔍 ITC Addresses:', itcPathResults.map(r => r.address));
    
    // Auto-select first path with funds, or default to BIP84
    const btcWithFunds = btcPathResults.find(p => p.utxoCount > 0);
    const itcWithFunds = itcPathResults.find(p => p.balance > 0);
    
    selectedBtcPath = btcWithFunds?.path || btcPathResults[0]?.path || null;
    selectedItcPath = itcWithFunds?.path || itcPathResults[0]?.path || null;
    
    // Show path selection UI
    showPathSelection = true;
    restoring = false;
  }
  
  async function confirmPathSelection() {
    if (!selectedBtcPath || !selectedItcPath || !normalizedMnemonic) {
      toastStore.error('Please select derivation paths');
      return;
    }
    
    restoring = true;
    
    try {
      const { ITCCrypto } = await import('../services/crypto/itc');
      const { BTCCrypto } = await import('../services/crypto/btc');
      const pin = localStorage.getItem('elara_pin') || '';
      
      const btcWallet = BTCCrypto.walletFromMnemonic(normalizedMnemonic, 0, selectedBtcPath);
      const itcWallet = ITCCrypto.walletFromMnemonic(normalizedMnemonic, 0, selectedItcPath);
      
      const walletId = await WalletStorageService.addWallet(
        normalizedMnemonic,
        pin,
        'Restored Wallet',
        btcWallet.address,
        itcWallet.address,
        'mainnet',
        undefined,
        undefined,
        selectedBtcPath,
        selectedItcPath,
        btcWallet.wif,
        itcWallet.wif,
        'lightning'
      );
      
      // Set as active wallet
      await WalletStorageService.setActiveWallet(walletId);
      
      // Unlock session
      sessionStore.unlock(pin);
      
      console.log('✅ Wallet restored with selected paths');
      console.log('BTC:', btcWallet.address, `(${selectedBtcPath})`);
      console.log('ITC:', itcWallet.address, `(${selectedItcPath})`);
      
      toastStore.success('Wallet restored successfully! 🎉');
      showPathSelection = false;
      restoring = false;
      setTimeout(() => onComplete(), 500);
    } catch (error) {
      console.error('❌ Path confirmation failed:', error);
      toastStore.error(error instanceof Error ? error.message : 'Failed to restore wallet');
      restoring = false;
    }
  }

  async function restoreFromWIF() {
    if (!wifKey.trim()) {
      throw new Error('Please enter a WIF private key');
    }

    try {
      // Get user's PIN for encryption
      const pin = localStorage.getItem('elara_pin') || '';
      if (!pin) {
        throw new Error('PIN not found - please set up PIN first');
      }

      // Import BOTH BTC and ITC from the same WIF key (same secp256k1 keypair!)
      const walletData = CryptoService.importMultiCoinFromWIF(wifKey.trim());
      
      // Save using new WalletStorageService (with WIF encryption)
      const label = `Wallet ${new Date().toLocaleDateString()}`;
      await WalletStorageService.addWallet(
        '',
        pin,
        label,
        walletData.btc.address,
        walletData.itc.address,
        'mainnet',
        undefined,
        undefined,
        undefined,
        undefined,
        walletData.btc.wif,
        walletData.itc.wif,
        'lightning'
      );

      // Set as active wallet
      const wallets = await WalletStorageService.getAllWallets();
      const newWallet = wallets[wallets.length - 1];
      if (newWallet) {
        await WalletStorageService.setActiveWallet(newWallet.id);
      }
      
      // 🔓 CRITICAL: Unlock session with PIN so auto-sync works immediately!
      sessionStore.unlock(pin);
      
      console.log('✅ Multi-coin wallet restored from WIF');
      console.log('BTC:', walletData.btc.address);
      console.log('ITC:', walletData.itc.address);
      
      toastStore.success('Multi-coin wallet restored! ₿⛓️');
      restoring = false;
      setTimeout(() => onComplete(), 500);
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : 'Invalid WIF private key');
    }
  }

  async function restoreWatchOnly() {
    const btcAddr = watchBtcAddress.trim();
    const itcAddr = watchItcAddress.trim();
    
    // At least one address must be provided
    if (!btcAddr && !itcAddr) {
      throw new Error('Please enter at least one address to watch');
    }
    
    // Validate BTC address if provided
    if (btcAddr && !btcAddr.match(/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/)) {
      throw new Error('Invalid Bitcoin address');
    }
    
    // Validate ITC address if provided
    if (itcAddr && !itcAddr.startsWith('itc1')) {
      throw new Error('Invalid Interchained address (must start with itc1)');
    }
    
    // Generate label based on what's being watched
    let label = 'Watch-Only';
    if (btcAddr && itcAddr) {
      label = 'Watch BTC + ITC';
    } else if (btcAddr) {
      label = `BTC Watch ${btcAddr.substring(0, 8)}...`;
    } else if (itcAddr) {
      label = `ITC Watch ${itcAddr.substring(0, 8)}...`;
    }
    
    console.log('👁️ Adding watch-only wallet:');
    if (btcAddr) console.log('  BTC:', btcAddr);
    if (itcAddr) console.log('  ITC:', itcAddr);
    
    // Add to multi-wallet collection
    const walletId = await WalletStorageService.addWatchOnlyWallet(
      label,
      btcAddr || null,
      itcAddr || null,
      'mainnet'
    );
    
    // Set as active wallet
    await WalletStorageService.setActiveWallet(walletId);
    
    toastStore.success('Watch-only wallet added! 👁️');
    setTimeout(() => onComplete(), 500);
  }
</script>

<div class="restore-wallet" data-testid="screen-restore-wallet">
  <!-- Background Effects -->
  <div class="bg-gradient"></div>
  
  <div class="content-wrapper">
    <div class="header">
      {#if onBack}
        <button class="back-button" on:click={onBack} data-testid="button-back">
          ← Back
        </button>
      {/if}
      <div class="icon-container">
        <div class="icon-glow"></div>
        <span class="icon">🔓</span>
      </div>
      <h1 class="title">Restore Wallet</h1>
      <p class="subtitle">Import your existing wallet or watch an address</p>
    </div>

    <!-- Method Selector -->
    <div class="method-selector">
      <button 
        class="method-tab {restoreMethod === 'seed' ? 'active' : ''}"
        on:click={() => restoreMethod = 'seed'}
        data-testid="tab-seed"
      >
        <span class="tab-icon">🌱</span>
        <span class="tab-label">Seed Phrase</span>
      </button>
      <button 
        class="method-tab {restoreMethod === 'wif' ? 'active' : ''}"
        on:click={() => restoreMethod = 'wif'}
        data-testid="tab-wif"
      >
        <span class="tab-icon">🔑</span>
        <span class="tab-label">WIF Key</span>
      </button>
      <button 
        class="method-tab {restoreMethod === 'watch' ? 'active' : ''}"
        on:click={() => restoreMethod = 'watch'}
        data-testid="tab-watch"
      >
        <span class="tab-icon">👁️</span>
        <span class="tab-label">Watch Only</span>
      </button>
    </div>

    <!-- Restore Forms -->
    <div class="restore-form">
      {#if restoreMethod === 'seed'}
        <Card glass={true} padding="lg">
          <div class="form-section">
            <label class="form-label">
              <span class="label-text">Recovery Seed Phrase</span>
              <span class="label-hint">12 or 24 words</span>
            </label>
            <textarea
              class="seed-textarea"
              placeholder="word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12"
              bind:value={seedPhrase}
              rows="5"
              data-testid="input-seed-phrase"
            ></textarea>
            <div class="word-counter">
              {seedPhrase.trim().split(/\s+/).filter(w => w).length} / 12+ words
            </div>
          </div>

          <div class="info-box">
            <div class="info-icon">ℹ️</div>
            <div class="info-text">
              <strong>Multi-Coin Restore</strong><br/>
              This will restore both your BTC and ITC wallets from the same seed.
            </div>
          </div>
        </Card>

      {:else if restoreMethod === 'wif'}
        <Card glass={true} padding="lg">
          <div class="form-section">
            <label class="form-label">
              <span class="label-text">WIF Private Key</span>
              <span class="label-hint">Starts with K, L, or 5</span>
            </label>
            <input
              type="text"
              class="wif-input"
              placeholder="L1234abcd..."
              bind:value={wifKey}
              data-testid="input-wif-key"
            />
          </div>

          <div class="info-box success">
            <div class="info-icon">💎</div>
            <div class="info-text">
              <strong>Multi-Coin Support</strong><br/>
              WIF keys restore both Bitcoin (BTC) and Interchained (ITC) wallets.
            </div>
          </div>
        </Card>

      {:else if restoreMethod === 'watch'}
        <Card glass={true} padding="lg">
          <div class="form-section">
            <label class="form-label">
              <span class="label-text">Bitcoin Address (Optional)</span>
              <span class="label-hint">bc1... or 1... or 3...</span>
            </label>
            <input
              type="text"
              class="watch-input"
              placeholder="bc1q..."
              bind:value={watchBtcAddress}
              data-testid="input-watch-btc"
            />
          </div>

          <div class="form-section">
            <label class="form-label">
              <span class="label-text">Interchained Address (Optional)</span>
              <span class="label-hint">itc1...</span>
            </label>
            <input
              type="text"
              class="watch-input"
              placeholder="itc1..."
              bind:value={watchItcAddress}
              data-testid="input-watch-itc"
            />
          </div>

          <div class="info-box">
            <div class="info-icon">👁️</div>
            <div class="info-text">
              <strong>View Only</strong><br/>
              Enter one or both addresses. You can track balances and transactions, but cannot send funds.
            </div>
          </div>
        </Card>
      {/if}

      <!-- Restore Button -->
      <Button 
        variant="primary" 
        size="lg" 
        fullWidth={true}
        disabled={restoring}
        icon={RotateCcw}
        pulse={!restoring}
        on:click={handleRestore}
        data-testid="button-restore"
      >
        {restoring ? 'Restoring...' : 'Restore Wallet'}
      </Button>
    </div>
  </div>
  
  <!-- Path Selection Modal -->
  {#if showPathSelection}
    <div class="path-modal-overlay" on:click={() => {}} data-testid="path-selection-modal">
      <div class="path-modal" on:click|stopPropagation>
        <div class="path-modal-header">
          <h2>Select Derivation Paths</h2>
          <p>Choose which paths to use for BTC and ITC</p>
        </div>
        
        <div class="path-sections">
          <!-- BTC Path Selection -->
          <div class="path-section">
            <h3 class="path-section-title">₿ Bitcoin (BTC)</h3>
            <div class="path-options">
              {#each btcPathResults as result}
                <button
                  class="path-option {selectedBtcPath === result.path ? 'selected' : ''}"
                  on:click={() => selectedBtcPath = result.path}
                  data-testid="path-option-btc-{result.name}"
                >
                  <div class="path-option-header">
                    <span class="path-name">{result.name}</span>
                    {#if result.utxoCount > 0}
                      <span class="path-badge">{result.utxoCount} UTXOs</span>
                    {:else}
                      <span class="path-badge empty">Empty</span>
                    {/if}
                  </div>
                  <div class="path-details">
                    <code class="path-code">{result.path}</code>
                    <div class="path-address">{result.address}</div>
                  </div>
                </button>
              {/each}
            </div>
          </div>
          
          <!-- ITC Path Selection -->
          <div class="path-section">
            <h3 class="path-section-title">⛓️ Interchained (ITC)</h3>
            <div class="path-options">
              {#each itcPathResults as result}
                <button
                  class="path-option {selectedItcPath === result.path ? 'selected' : ''}"
                  on:click={() => selectedItcPath = result.path}
                  data-testid="path-option-itc-{result.name}"
                >
                  <div class="path-option-header">
                    <span class="path-name">{result.name}</span>
                    {#if result.balance > 0}
                      <span class="path-badge">{(result.balance / 100000000).toFixed(8)} ITC</span>
                    {:else}
                      <span class="path-badge empty">Empty</span>
                    {/if}
                  </div>
                  <div class="path-details">
                    <code class="path-code">{result.path}</code>
                    <div class="path-address">{result.address}</div>
                  </div>
                </button>
              {/each}
            </div>
          </div>
        </div>
        
        <div class="path-modal-footer">
          <Button
            variant="secondary"
            size="md"
            on:click={() => showPathSelection = false}
            data-testid="button-cancel-paths"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={!selectedBtcPath || !selectedItcPath || restoring}
            on:click={confirmPathSelection}
            data-testid="button-confirm-paths"
          >
            {restoring ? 'Restoring...' : 'Confirm Selection'}
          </Button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .restore-wallet {
    position: relative;
    min-height: 100vh;
    background: #0A0A0F;
    overflow: hidden;
  }

  .bg-gradient {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 20%, rgba(255, 215, 0, 0.1), transparent 50%);
    pointer-events: none;
  }

  .content-wrapper {
    position: relative;
    z-index: 1;
    padding: 40px 24px;
    max-width: 440px;
    margin: 0 auto;
  }

  .header {
    text-align: center;
    margin-bottom: 32px;
    position: relative;
  }

  .back-button {
    position: absolute;
    top: 0;
    left: 0;
    padding: 8px 16px;
    background: rgba(255, 215, 0, 0.1);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 8px;
    color: #FFD700;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .back-button:hover {
    background: rgba(255, 215, 0, 0.2);
    border-color: #FFD700;
    transform: translateX(-2px);
  }

  .back-button:active {
    transform: translateX(-1px);
  }

  .icon-container {
    position: relative;
    display: inline-block;
    margin-bottom: 16px;
  }

  .icon-glow {
    position: absolute;
    inset: -20px;
    background: radial-gradient(circle, rgba(255, 215, 0, 0.3), transparent 70%);
    filter: blur(20px);
    animation: pulse 2s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 0.5; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.1); }
  }

  .icon {
    font-size: 64px;
    position: relative;
    display: block;
  }

  .title {
    font-size: 28px;
    font-weight: 800;
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin: 0 0 8px 0;
  }

  .subtitle {
    font-size: 15px;
    color: rgba(255, 255, 255, 0.6);
    margin: 0;
  }

  /* Method Selector */
  .method-selector {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 24px;
    background: rgba(0, 0, 0, 0.3);
    padding: 6px;
    border-radius: 16px;
  }

  .method-tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 12px 8px;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 12px;
    color: rgba(255, 255, 255, 0.5);
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .method-tab:hover {
    background: rgba(255, 215, 0, 0.05);
    color: rgba(255, 255, 255, 0.8);
  }

  .method-tab.active {
    background: rgba(255, 215, 0, 0.15);
    border-color: rgba(255, 215, 0, 0.4);
    color: #FFD700;
  }

  .tab-icon {
    font-size: 24px;
  }

  .tab-label {
    font-size: 11px;
    font-weight: 600;
  }

  /* Form Sections */
  .restore-form {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .form-section {
    margin-bottom: 20px;
  }

  .form-section:last-child {
    margin-bottom: 0;
  }

  .form-label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .label-text {
    font-size: 14px;
    font-weight: 600;
    color: #FFD700;
  }

  .label-hint {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.4);
    font-family: 'Monaco', monospace;
  }

  /* Inputs */
  .seed-textarea {
    width: 100%;
    padding: 16px;
    background: rgba(0, 0, 0, 0.4);
    border: 2px solid rgba(255, 215, 0, 0.2);
    border-radius: 12px;
    color: #FFD700;
    font-family: 'Monaco', monospace;
    font-size: 14px;
    line-height: 1.6;
    resize: none;
    transition: all 0.3s ease;
  }

  .seed-textarea:focus {
    outline: none;
    border-color: #FFD700;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.3);
  }

  .wif-input,
  .watch-input {
    width: 100%;
    padding: 14px;
    background: rgba(0, 0, 0, 0.4);
    border: 2px solid rgba(255, 215, 0, 0.2);
    border-radius: 12px;
    color: #FFD700;
    font-family: 'Monaco', monospace;
    font-size: 14px;
    transition: all 0.3s ease;
  }

  .wif-input:focus,
  .watch-input:focus {
    outline: none;
    border-color: #FFD700;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.3);
  }

  .word-counter {
    font-size: 12px;
    color: rgba(255, 215, 0, 0.5);
    font-family: 'Monaco', monospace;
    margin-top: 8px;
  }

  /* Coin Selector */
  .coin-selector {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }

  .coin-option {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 16px;
    background: rgba(0, 0, 0, 0.3);
    border: 2px solid rgba(255, 215, 0, 0.2);
    border-radius: 12px;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .coin-option:hover {
    background: rgba(255, 215, 0, 0.05);
  }

  .coin-option.selected {
    background: rgba(255, 215, 0, 0.15);
    border-color: #FFD700;
  }

  .coin-icon {
    font-size: 32px;
  }

  .coin-name {
    font-size: 14px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.8);
  }

  .coin-option.selected .coin-name {
    color: #FFD700;
  }

  /* Info Box */
  .info-box {
    display: flex;
    gap: 12px;
    padding: 16px;
    background: rgba(0, 240, 255, 0.05);
    border: 1px solid rgba(0, 240, 255, 0.2);
    border-radius: 12px;
    margin-top: 20px;
  }

  .info-box.warning {
    background: rgba(255, 193, 7, 0.05);
    border-color: rgba(255, 193, 7, 0.3);
  }

  .info-icon {
    font-size: 20px;
    flex-shrink: 0;
  }

  .info-text {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.8);
    line-height: 1.5;
  }

  .info-text strong {
    color: #FFD700;
  }

  /* Path Selection Modal */
  .path-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.85);
    backdrop-filter: blur(8px);
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  .path-modal {
    background: linear-gradient(135deg, rgba(20, 20, 30, 0.98), rgba(15, 15, 25, 0.98));
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 16px;
    max-width: 600px;
    width: 100%;
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  }

  .path-modal-header {
    padding: 24px;
    border-bottom: 1px solid rgba(255, 215, 0, 0.2);
  }

  .path-modal-header h2 {
    font-size: 24px;
    font-weight: 700;
    color: #FFD700;
    margin: 0 0 8px 0;
  }

  .path-modal-header p {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.6);
    margin: 0;
  }

  .path-sections {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .path-section-title {
    font-size: 16px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.9);
    margin: 0 0 12px 0;
  }

  .path-options {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .path-option {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    cursor: pointer;
    transition: all 0.2s ease;
    text-align: left;
  }

  .path-option:hover {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 215, 0, 0.3);
  }

  .path-option.selected {
    background: rgba(255, 215, 0, 0.1);
    border-color: #FFD700;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.2);
  }

  .path-option-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .path-name {
    font-size: 14px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.9);
  }

  .path-option.selected .path-name {
    color: #FFD700;
  }

  .path-badge {
    font-size: 11px;
    font-weight: 600;
    padding: 4px 8px;
    background: rgba(0, 240, 255, 0.15);
    color: #00F0FF;
    border-radius: 6px;
  }

  .path-badge.empty {
    background: rgba(255, 255, 255, 0.05);
    color: rgba(255, 255, 255, 0.4);
  }

  .path-details {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .path-code {
    font-family: 'Courier New', monospace;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.6);
  }

  .path-option.selected .path-code {
    color: #FFD700;
  }

  .path-address {
    font-family: 'Courier New', monospace;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.4);
  }

  .path-modal-footer {
    padding: 24px;
    border-top: 1px solid rgba(255, 215, 0, 0.2);
    display: flex;
    gap: 12px;
    justify-content: flex-end;
  }
</style>

