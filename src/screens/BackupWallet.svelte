<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import Badge from '../components/Badge.svelte';
  import { EncryptionService } from '../utils/encryption';
  import { toastStore } from '../stores/toastStore';
  import { haptics } from '../utils/haptics';
  import { Eye, EyeOff, Check, ArrowLeft, Copy, ShieldCheck, Key } from 'lucide-svelte';
  import { WalletStorageService } from '../utils/walletStorage';

  export let onComplete: () => void;

  let step = 1;
  let seedPhrase = '';
  let btcWif = '';
  let itcWif = '';
  let walletType = '';
  let revealed = false;
  let revealedWords = new Set<number>();
  let allRevealed = false;
  let showCopyWarning = false;
  let clipboardTimer: ReturnType<typeof setTimeout> | null = null;
  let clipboardCountdown = 60;
  let wifRevealed = false;
  let confirmedWords: string[] = [];
  let selectedWords: string[] = [];
  let shuffledWords: string[] = [];
  let isValid = false;
  let pinInput = '';
  let verifying = false;
  let decrypting = false;
  let backupTab: 'seed' | 'wif' = 'wif';

  onMount(async () => {
    try {
      const { PrivacyScreen } = await import('@capacitor-community/privacy-screen');
      await PrivacyScreen.enable();
    } catch (_) {}
  });

  onDestroy(async () => {
    try {
      const { PrivacyScreen } = await import('@capacitor-community/privacy-screen');
      await PrivacyScreen.disable();
    } catch (_) {}
    if (clipboardTimer) clearTimeout(clipboardTimer);
  });

  $: {
    isValid = selectedWords.join(' ') === seedPhrase;
  }

  async function verifyPIN() {
    if (!pinInput || pinInput.length < 4) {
      toastStore.error('Please enter your PIN');
      return;
    }

    verifying = true;
    decrypting = true;

    try {
      const collection = await WalletStorageService.getCollection();
      
      if (!collection.wallets || collection.wallets.length === 0) {
        throw new Error('No wallets found - please create a wallet first');
      }
      
      const activeWallet = collection.wallets.find((w: any) => w.id === collection.activeWalletId) || collection.wallets[0];
      
      if (!activeWallet) {
        throw new Error('No wallets available for backup');
      }

      walletType = activeWallet.walletType || 'lightning';

      if (activeWallet.encryptedMnemonic) {
        try {
          seedPhrase = await EncryptionService.decrypt(activeWallet.encryptedMnemonic, pinInput);
        } catch (e) {
          // WIF-only wallet may have empty mnemonic
        }
      }

      if (activeWallet.btc?.encryptedWif) {
        try {
          btcWif = await EncryptionService.decrypt(activeWallet.btc.encryptedWif, pinInput);
        } catch (e) {}
      }
      if (activeWallet.itc?.encryptedWif) {
        try {
          itcWif = await EncryptionService.decrypt(activeWallet.itc.encryptedWif, pinInput);
        } catch (e) {}
      }

      if (!seedPhrase && !btcWif && !itcWif) {
        throw new Error('Incorrect PIN - please try again');
      }

      if (seedPhrase) {
        const words = seedPhrase.split(' ');
        shuffledWords = [...words].sort(() => Math.random() - 0.5);
      }

      if (btcWif || itcWif) {
        backupTab = 'wif';
      } else {
        backupTab = 'seed';
      }

      haptics.success();
      toastStore.success('PIN verified!');
      
      setTimeout(() => {
        step = 3;
        verifying = false;
        decrypting = false;
        pinInput = '';
      }, 500);

    } catch (error) {
      let errorMsg = 'Verification failed';
      
      if (error instanceof Error) {
        if (error.message.includes('decrypt') || error.message.includes('Incorrect')) {
          errorMsg = 'Incorrect PIN - please try again';
        } else if (error.message.includes('No wallet')) {
          errorMsg = 'No wallet found - please create a wallet first';
        } else {
          errorMsg = error.message;
        }
      }
      
      toastStore.error(errorMsg);
      pinInput = '';
      verifying = false;
      decrypting = false;
    }
  }

  function handleReveal() {
    revealed = true;
    revealedWords = new Set<number>();
    allRevealed = false;
  }

  function toggleWord(index: number) {
    const next = new Set(revealedWords);
    if (next.has(index)) { next.delete(index); } else { next.add(index); }
    revealedWords = next;
    allRevealed = next.size === seedPhrase.split(' ').length;
  }

  function revealAllWords() {
    const words = seedPhrase.split(' ');
    revealedWords = new Set(words.map((_, i) => i));
    allRevealed = true;
  }

  function hideAllWords() {
    revealedWords = new Set<number>();
    allRevealed = false;
  }

  function handleContinueToConfirm() {
    step = 4;
  }

  function handleWordClick(word: string) {
    if (selectedWords.includes(word)) {
      selectedWords = selectedWords.filter(w => w !== word);
    } else {
      selectedWords = [...selectedWords, word];
    }
  }

  function handleCopyPhrase() {
    showCopyWarning = true;
  }

  async function handleConfirmCopy() {
    showCopyWarning = false;
    try {
      await navigator.clipboard.writeText(seedPhrase);
      haptics.light();
      clipboardCountdown = 60;
      toastStore.show('Copied! Clipboard clears in 60s', 'warning');
      const tick = () => {
        clipboardCountdown--;
        if (clipboardCountdown <= 0) {
          navigator.clipboard.writeText('').catch(() => {});
          toastStore.show('Clipboard cleared for security', 'info');
        } else {
          clipboardTimer = setTimeout(tick, 1000);
        }
      };
      if (clipboardTimer) clearTimeout(clipboardTimer);
      clipboardTimer = setTimeout(tick, 1000);
    } catch (_) {
      toastStore.error('Clipboard access denied');
    }
  }

  function handleComplete() {
    if (isValid) {
      haptics.success();
      toastStore.show('Backup complete! Your wallet is secured.', 'success');
      setTimeout(() => {
        onComplete();
      }, 500);
    }
  }
</script>

<div class="backup-wallet" data-testid="screen-backup" in:fade={{ duration: 300 }}>
  {#if step === 1}
    <!-- Step 1: Warning Screen -->
    <div class="warning-screen">
      <div class="warning-icon">🔐</div>
      <h1 class="title">Backup Your Wallet</h1>
      <p class="subtitle">
        Your recovery phrase is the only way to restore your wallet if you lose access to your device.
      </p>

      <Card glass={true} padding="lg">
        <div class="warning-list">
          <div class="warning-item">
            <span class="check">✓</span>
            <div class="warning-text">
              <strong>Write it down</strong> on paper and store it safely
            </div>
          </div>
          <div class="warning-item">
            <span class="check">✓</span>
            <div class="warning-text">
              <strong>Never share</strong> your recovery phrase with anyone
            </div>
          </div>
          <div class="warning-item">
            <span class="check">✓</span>
            <div class="warning-text">
              <strong>Keep it offline</strong> - don't store it digitally
            </div>
          </div>
          <div class="warning-item">
            <span class="cross">✗</span>
            <div class="warning-text">
              <strong>Never screenshot</strong> or save it in cloud storage
            </div>
          </div>
        </div>
      </Card>

      <Card glass={true} padding="md">
        <div class="danger-warning">
          <div class="danger-icon">⚠️</div>
          <div class="danger-text">
            Anyone with your recovery phrase can access and steal your funds. Treat it like cash.
          </div>
        </div>
      </Card>

      <Button
        variant="primary"
        size="lg"
        fullWidth={true}
        icon={ShieldCheck}
        on:click={() => step = 2}
        data-testid="button-start-backup"
      >
        I Understand, Show Recovery Phrase
      </Button>
    </div>

  {:else if step === 2}
    <!-- Step 2: PIN Verification -->
    <div class="pin-verify-screen">
      <div class="lock-icon">🔐</div>
      <h1 class="title">Verify Your PIN</h1>
      <p class="subtitle">Enter your PIN to decrypt and view your recovery phrase</p>

      <Card glass={true} padding="lg">
        <div class="pin-input-section">
          <label class="input-label">Enter PIN</label>
          <input
            type="password"
            inputmode="numeric"
            maxlength="6"
            class="pin-input-field"
            placeholder="••••••"
            bind:value={pinInput}
            on:keyup={(e) => e.key === 'Enter' && verifyPIN()}
            data-testid="input-pin-verify"
          />
        </div>
      </Card>

      {#if decrypting}
        <div class="decrypting-status">
          <div class="spinner"></div>
          <p>Decrypting recovery phrase...</p>
        </div>
      {/if}

      <Button
        variant="primary"
        size="lg"
        fullWidth={true}
        disabled={verifying || !pinInput}
        icon={Key}
        on:click={verifyPIN}
        data-testid="button-verify-pin"
      >
        {verifying ? 'Verifying...' : 'Verify & Continue'}
      </Button>

      <Button
        variant="ghost"
        size="md"
        fullWidth={true}
        icon={ArrowLeft}
        on:click={() => step = 1}
        data-testid="button-back"
      >
        Back
      </Button>
    </div>

  {:else if step === 3}
    <div class="phrase-screen">
      <h1 class="title">Backup Your Keys</h1>
      <p class="subtitle">
        Write down your keys and store them safely. Never share them with anyone.
      </p>

      {#if (btcWif || itcWif) && seedPhrase}
        <div class="backup-tabs">
          <button
            class="backup-tab {backupTab === 'wif' ? 'active' : ''}"
            on:click={() => backupTab = 'wif'}
            data-testid="tab-wif"
          >
            🔑 WIF Keys
          </button>
          <button
            class="backup-tab {backupTab === 'seed' ? 'active' : ''}"
            on:click={() => backupTab = 'seed'}
            data-testid="tab-seed"
          >
            🌱 Seed Phrase
          </button>
        </div>
      {/if}

      {#if backupTab === 'wif' && (btcWif || itcWif)}
        <Card glass={true} padding="lg">
          {#if !wifRevealed}
            <div class="phrase-hidden">
              <div class="hidden-icon">🔑</div>
              <p class="hidden-text">Tap to reveal your WIF private keys</p>
              <p class="hidden-subtext">Make sure no one is watching your screen</p>
              <Button
                variant="secondary"
                size="md"
                fullWidth={true}
                icon={Eye}
                on:click={() => wifRevealed = true}
                data-testid="button-reveal-wif"
              >
                Reveal WIF Keys
              </Button>
            </div>
          {:else}
            <div class="wif-revealed" data-testid="wif-display">
              {#if btcWif}
                <div class="wif-section">
                  <div class="wif-label">Bitcoin (BTC)</div>
                  <div class="wif-key" data-testid="wif-btc">{btcWif}</div>
                </div>
              {/if}
              {#if itcWif}
                <div class="wif-section">
                  <div class="wif-label">Interchained (ITC)</div>
                  <div class="wif-key" data-testid="wif-itc">{itcWif}</div>
                </div>
              {/if}
            </div>
          {/if}
        </Card>

        {#if wifRevealed}
          <Card glass={true} padding="md">
            <div class="reminder">
              <div class="reminder-icon">⚠️</div>
              <div class="reminder-text">
                <strong>WIF keys give full access</strong> to your funds. Anyone with these keys can spend your coins. Write them down and store offline.
              </div>
            </div>
          </Card>

          <Button
            variant="primary"
            size="lg"
            fullWidth={true}
            icon={Check}
            pulse={true}
            on:click={() => { haptics.success(); toastStore.success('Backup complete!'); setTimeout(() => onComplete(), 500); }}
            data-testid="button-done-wif"
          >
            I've Saved My Keys
          </Button>

          <Button
            variant="ghost"
            size="md"
            fullWidth={true}
            icon={ArrowLeft}
            on:click={onComplete}
            data-testid="button-back-from-backup"
          >
            Back
          </Button>
        {/if}

      {:else if backupTab === 'seed' && seedPhrase}
        <Card glass={true} padding="lg">
          {#if !revealed}
            <div class="phrase-hidden">
              <div class="hidden-icon">🌱</div>
              <p class="hidden-text">Tap to reveal your recovery phrase</p>
              <p class="hidden-subtext">Make sure no one is watching</p>
              <Button
                variant="secondary"
                size="md"
                fullWidth={true}
                icon={Eye}
                on:click={handleReveal}
                data-testid="button-reveal-phrase"
              >
                Reveal Recovery Phrase
              </Button>
            </div>
          {:else}
            <div class="phrase-revealed" data-testid="seed-phrase-display">
              <div class="reveal-controls">
                <span class="reveal-hint">Tap word to reveal · Tap again to hide</span>
                <button class="reveal-all-btn" on:click={allRevealed ? hideAllWords : revealAllWords} data-testid="button-reveal-all">
                  {#if allRevealed}<EyeOff size={14} />&nbsp;Hide All{:else}<Eye size={14} />&nbsp;Reveal All{/if}
                </button>
              </div>
              <div class="phrase-grid">
                {#each seedPhrase.split(' ') as word, index}
                  <div class="word-item {revealedWords.has(index) ? 'word-revealed' : 'word-blurred'}"
                       on:click={() => toggleWord(index)}
                       data-testid="word-{index}">
                    <span class="word-number">{index + 1}</span>
                    <span class="word-text">{word}</span>
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </Card>

        {#if revealed}
          <Card glass={true} padding="md">
            <div class="reminder">
              <div class="reminder-icon">💡</div>
              <div class="reminder-text">
                <strong>Pro tip:</strong> Store this phrase in a safe place, like a fireproof safe or safety deposit box.
              </div>
            </div>
          </Card>

          <Button
            variant="primary"
            size="lg"
            fullWidth={true}
            icon={Check}
            pulse={true}
            on:click={handleContinueToConfirm}
            data-testid="button-continue-verify"
          >
            I've Saved It Securely
          </Button>

          <Button
            variant="ghost"
            size="md"
            fullWidth={true}
            icon={ArrowLeft}
            on:click={onComplete}
            data-testid="button-back-from-seed"
          >
            Back
          </Button>
        {/if}

      {:else}
        <Card glass={true} padding="lg">
          <div class="phrase-hidden">
            <div class="hidden-icon">⚠️</div>
            <p class="hidden-text">No backup data available</p>
            <p class="hidden-subtext">This wallet type may not have exportable keys</p>
          </div>
        </Card>

        <Button
          variant="ghost"
          size="md"
          fullWidth={true}
          icon={ArrowLeft}
          on:click={onComplete}
          data-testid="button-back-no-data"
        >
          Back
        </Button>
      {/if}
    </div>

  {:else if step === 4}
    <!-- Step 4: Confirm Seed Phrase -->
    <div class="confirm-screen">
      <h1 class="title">Confirm Recovery Phrase</h1>
      <p class="subtitle">
        Select the words in the correct order to verify you've saved your recovery phrase.
      </p>

      <Card glass={true} padding="lg">
        <div class="selected-words" data-testid="selected-words">
          {#if selectedWords.length === 0}
            <div class="placeholder">Select words in order...</div>
          {:else}
            {#each selectedWords as word, index}
              <button
                class="selected-word"
                on:click={() => handleWordClick(word)}
                data-testid="selected-word-{index}"
              >
                <span class="selected-number">{index + 1}</span>
                {word}
                <span class="remove">×</span>
              </button>
            {/each}
          {/if}
        </div>
      </Card>

      <div class="word-bank">
        {#each shuffledWords as word}
          <button
            class="bank-word {selectedWords.includes(word) ? 'used' : ''}"
            on:click={() => handleWordClick(word)}
            disabled={selectedWords.includes(word)}
            data-testid="bank-word-{word}"
          >
            {word}
          </button>
        {/each}
      </div>

      {#if isValid}
        <Card glass={true} padding="md">
          <div class="success-message">
            <div class="success-icon">✓</div>
            <div class="success-text">
              Perfect! Your recovery phrase is confirmed.
            </div>
          </div>
        </Card>
      {/if}

      <Button
        variant="primary"
        size="lg"
        fullWidth={true}
        disabled={!isValid}
        on:click={handleComplete}
        data-testid="button-complete-backup"
      >
        Complete Backup
      </Button>
    </div>
  {/if}
</div>

{#if showCopyWarning}
  <div class="copy-warning-overlay" on:click={() => showCopyWarning = false} role="dialog" aria-modal="true">
    <div class="copy-warning-card" on:click|stopPropagation>
      <div class="cw-icon">⚠️</div>
      <h3 class="cw-title">Security Risk</h3>
      <p class="cw-text">Copying your seed phrase to clipboard is a security risk. Other apps may read your clipboard. It will be cleared automatically in 60 seconds.</p>
      <div class="cw-buttons">
        <button class="cw-cancel" on:click={() => showCopyWarning = false} data-testid="button-copy-cancel">Cancel</button>
        <button class="cw-confirm" on:click={handleConfirmCopy} data-testid="button-copy-confirm">Copy Anyway</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .backup-wallet {
    padding: 24px;
    max-width: 480px;
    margin: 0 auto;
    min-height: 100vh;
  }

  .warning-screen,
  .phrase-screen,
  .confirm-screen {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .warning-icon {
    font-size: 72px;
    text-align: center;
    margin-bottom: 16px;
  }

  .title {
    font-size: 28px;
    font-weight: 700;
    color: var(--text-primary);
    text-align: center;
    margin: 0;
  }

  .subtitle {
    font-size: 14px;
    color: var(--text-secondary);
    text-align: center;
    margin: 0;
    line-height: 1.5;
  }

  .warning-list {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .warning-item {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .check {
    font-size: 20px;
    color: var(--success);
  }

  .cross {
    font-size: 20px;
    color: var(--danger);
  }

  .warning-text {
    font-size: 14px;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .warning-text strong {
    color: var(--text-primary);
    font-weight: 600;
  }

  .danger-warning {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .danger-icon {
    font-size: 24px;
  }

  .danger-text {
    font-size: 13px;
    color: var(--warning);
    line-height: 1.5;
  }

  .phrase-hidden {
    text-align: center;
    padding: 32px 16px;
  }

  .hidden-icon {
    font-size: 48px;
    margin-bottom: 16px;
  }

  .hidden-text {
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 8px 0;
  }

  .hidden-subtext {
    font-size: 13px;
    color: var(--text-secondary);
    margin: 0 0 24px 0;
  }

  .phrase-revealed {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .phrase-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }

  .word-item {
    padding: 12px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .word-number {
    font-size: 11px;
    color: var(--text-tertiary);
    width: 20px;
  }

  .word-text {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    font-family: var(--font-mono);
  }

  .phrase-actions {
    display: flex;
    justify-content: center;
    padding-top: 8px;
  }

  .reminder {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }

  .reminder-icon {
    font-size: 20px;
  }

  .reminder-text {
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .reminder-text strong {
    color: var(--text-primary);
  }

  .selected-words {
    min-height: 120px;
    padding: 16px;
    background: rgba(255, 255, 255, 0.03);
    border: 2px dashed rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: flex-start;
  }

  .placeholder {
    font-size: 14px;
    color: var(--text-tertiary);
    width: 100%;
    text-align: center;
    padding: 32px 0;
  }

  .selected-word {
    padding: 8px 12px;
    background: var(--accent);
    border: none;
    border-radius: 8px;
    color: white;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 6px;
    transition: all 0.2s ease;
  }

  .selected-word:hover {
    opacity: 0.8;
  }

  .selected-number {
    font-size: 10px;
    opacity: 0.7;
  }

  .remove {
    font-size: 16px;
    opacity: 0.7;
  }

  .word-bank {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 16px;
    background: rgba(255, 255, 255, 0.02);
    border-radius: 12px;
  }

  .bank-word {
    padding: 10px 16px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    color: var(--text-primary);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .bank-word:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
    border-color: var(--accent);
  }

  .bank-word.used {
    opacity: 0.3;
    cursor: not-allowed;
  }

  .success-message {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: center;
  }

  .success-icon {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--success);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-weight: 700;
  }

  .success-text {
    font-size: 14px;
    font-weight: 600;
    color: var(--success);
  }

  /* PIN Verification Styles */
  .pin-verify-screen {
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .lock-icon {
    font-size: 72px;
    margin-bottom: 8px;
  }

  .pin-input-section {
    text-align: left;
  }

  .input-label {
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: #FFD700;
    margin-bottom: 12px;
  }

  .pin-input-field {
    width: 100%;
    padding: 16px;
    background: rgba(0, 0, 0, 0.4);
    border: 2px solid rgba(255, 215, 0, 0.3);
    border-radius: 12px;
    color: #FFD700;
    font-size: 24px;
    font-family: 'Monaco', monospace;
    text-align: center;
    letter-spacing: 8px;
    transition: all 0.3s ease;
  }

  .pin-input-field:focus {
    outline: none;
    border-color: #FFD700;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.4);
  }

  .decrypting-status {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 16px;
    background: rgba(255, 215, 0, 0.1);
    border-radius: 12px;
    color: #FFD700;
    font-size: 14px;
  }

  .spinner {
    width: 20px;
    height: 20px;
    border: 3px solid rgba(255, 215, 0, 0.3);
    border-top-color: #FFD700;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .backup-tabs {
    display: flex;
    gap: 4px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 12px;
    padding: 4px;
  }

  .backup-tab {
    flex: 1;
    padding: 12px 16px;
    background: transparent;
    border: none;
    border-radius: 10px;
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .backup-tab.active {
    background: rgba(255, 215, 0, 0.15);
    color: #FFD700;
    border: 1px solid rgba(255, 215, 0, 0.3);
  }

  .wif-revealed {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .wif-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .wif-label {
    font-size: 13px;
    font-weight: 600;
    color: #FFD700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .wif-key {
    padding: 14px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 10px;
    color: var(--text-primary);
    font-size: 12px;
    font-family: 'Monaco', 'Menlo', monospace;
    word-break: break-all;
    line-height: 1.6;
    user-select: all;
  }

  /* ─── Tap-to-reveal words ─── */
  .reveal-controls {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  .reveal-hint {
    font-size: 11px;
    color: var(--text-tertiary);
    letter-spacing: 0.02em;
  }
  .reveal-all-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    background: none;
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 12px;
    color: rgba(255, 215, 0, 0.8);
    font-size: 11px;
    font-weight: 600;
    padding: 4px 10px;
    cursor: pointer;
    letter-spacing: 0.04em;
  }
  .word-item {
    cursor: pointer;
    transition: all 0.25s ease;
  }
  .word-item.word-blurred .word-text {
    filter: blur(8px);
    user-select: none;
    transition: filter 0.25s ease;
  }
  .word-item.word-revealed .word-text {
    filter: none;
    transition: filter 0.2s ease;
  }
  .word-item.word-blurred {
    border-color: rgba(255, 255, 255, 0.05);
  }
  .word-item.word-revealed {
    border-color: rgba(255, 215, 0, 0.25);
    box-shadow: 0 0 8px rgba(255, 215, 0, 0.08);
  }

  /* ─── Copy warning modal ─── */
  .copy-warning-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.75);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    padding: 24px;
  }
  .copy-warning-card {
    background: #12162A;
    border: 1px solid rgba(255, 160, 0, 0.4);
    border-radius: 20px;
    padding: 28px 24px;
    max-width: 320px;
    width: 100%;
    text-align: center;
    box-shadow: 0 0 40px rgba(255, 120, 0, 0.15);
  }
  .cw-icon { font-size: 36px; margin-bottom: 12px; }
  .cw-title {
    font-size: 18px;
    font-weight: 700;
    color: #FFD700;
    margin: 0 0 12px;
  }
  .cw-text {
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.5;
    margin: 0 0 24px;
  }
  .cw-buttons {
    display: flex;
    gap: 12px;
  }
  .cw-cancel, .cw-confirm {
    flex: 1;
    padding: 13px;
    border-radius: 12px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    border: none;
  }
  .cw-cancel {
    background: rgba(255, 255, 255, 0.07);
    color: var(--text-secondary);
  }
  .cw-confirm {
    background: rgba(255, 100, 0, 0.3);
    border: 1px solid rgba(255, 100, 0, 0.5);
    color: #FF8C00;
  }
  .cw-confirm:active { opacity: 0.8; }

</style>
