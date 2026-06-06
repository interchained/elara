<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import { haptics } from '../utils/haptics';
  import { PasskeyService } from '../utils/passkey';
  import { toastStore } from '../stores/toastStore';
  
  export let onUnlock: (pin?: string) => void;
  export let mode: 'setup' | 'verify' = 'verify';
  
  let pin = '';
  let firstPin = '';
  let savedPin = '';
  let error = '';
  let setupStep: 'enter' | 'confirm' = 'enter';
  let passkeyAvailable = false;
  let passkeyEnabled = false;
  let authenticating = false;
  let useBiometricView = false;
  
  const LOCKOUT_THRESHOLD = 5;
  const WIPE_THRESHOLD = 10;
  const LOCKOUT_DURATION_MS = 5 * 60 * 1000;
  const LS_ATTEMPTS_KEY = 'elara_pin_attempts';
  const LS_LOCKOUT_KEY = 'elara_pin_lockout_until';

  let failedAttempts = 0;
  let lockedOut = false;
  let lockoutRemaining = 0;
  let lockoutInterval: ReturnType<typeof setInterval> | null = null;
  let showWipeConfirm = false;

  $: attemptsRemaining = LOCKOUT_THRESHOLD - failedAttempts;
  $: lockoutMinutes = Math.floor(lockoutRemaining / 60);
  $: lockoutSeconds = lockoutRemaining % 60;

  function loadAttemptState() {
    const stored = localStorage.getItem(LS_ATTEMPTS_KEY);
    failedAttempts = stored ? parseInt(stored, 10) || 0 : 0;

    const lockoutUntil = localStorage.getItem(LS_LOCKOUT_KEY);
    if (lockoutUntil) {
      const until = parseInt(lockoutUntil, 10);
      const now = Date.now();
      if (now < until) {
        startLockoutCountdown(until);
      } else {
        localStorage.removeItem(LS_LOCKOUT_KEY);
      }
    }
  }

  function saveAttemptState() {
    localStorage.setItem(LS_ATTEMPTS_KEY, failedAttempts.toString());
  }

  function resetAttemptState() {
    failedAttempts = 0;
    lockedOut = false;
    lockoutRemaining = 0;
    showWipeConfirm = false;
    localStorage.removeItem(LS_ATTEMPTS_KEY);
    localStorage.removeItem(LS_LOCKOUT_KEY);
    if (lockoutInterval) {
      clearInterval(lockoutInterval);
      lockoutInterval = null;
    }
  }

  function startLockoutCountdown(untilTimestamp: number) {
    lockedOut = true;
    const updateRemaining = () => {
      const diff = Math.max(0, Math.ceil((untilTimestamp - Date.now()) / 1000));
      lockoutRemaining = diff;
      if (diff <= 0) {
        lockedOut = false;
        lockoutRemaining = 0;
        localStorage.removeItem(LS_LOCKOUT_KEY);
        if (lockoutInterval) {
          clearInterval(lockoutInterval);
          lockoutInterval = null;
        }
      }
    };
    updateRemaining();
    lockoutInterval = setInterval(updateRemaining, 1000);
  }

  function engageLockout() {
    const until = Date.now() + LOCKOUT_DURATION_MS;
    localStorage.setItem(LS_LOCKOUT_KEY, until.toString());
    startLockoutCountdown(until);
  }

  function handleFailedAttempt() {
    failedAttempts++;
    saveAttemptState();

    if (failedAttempts >= WIPE_THRESHOLD) {
      showWipeConfirm = true;
      error = 'Too many failed attempts';
    } else if (failedAttempts >= LOCKOUT_THRESHOLD) {
      engageLockout();
      error = 'Too many attempts. Wallet locked.';
    } else {
      error = `Incorrect PIN (${attemptsRemaining - 1} attempts remaining)`;
    }
  }

  function handleWipeWallet() {
    localStorage.clear();
    window.location.reload();
  }

  function handleDismissWipe() {
    showWipeConfirm = false;
    engageLockout();
  }
  
  const numbers = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  
  $: displayPin = '•'.repeat(pin.length);
  
  function handleNumber(num: string) {
    if (num === '') return;
    if (lockedOut || showWipeConfirm) return;
    
    haptics.light();
    
    if (num === '⌫') {
      pin = pin.slice(0, -1);
      error = '';
      return;
    }
    
    if (pin.length >= 6) return;
    
    pin += num;
    
    if (pin.length === 6) {
      if (mode === 'setup') {
        handleSetupPin();
      } else {
        handleVerifyPin();
      }
    }
  }
  
  function handleSetupPin() {
    if (setupStep === 'enter') {
      // Save the first PIN
      firstPin = pin;
      pin = '';
      setupStep = 'confirm';
      error = '';
      console.log('✅ First PIN saved:', firstPin.length, 'digits');
    } else {
      // Compare confirmation PIN with first PIN
      console.log('🔍 Comparing PINs:', { first: firstPin, confirm: pin, match: pin === firstPin });
      if (pin === firstPin) {
        savedPin = pin;
        haptics.success();
        console.log('✅ PIN setup complete!');
        setTimeout(() => {
          onUnlock(pin); // Pass PIN back to parent
        }, 300);
      } else {
        haptics.error();
        error = 'PINs do not match';
        console.log('❌ PINs do not match!', { first: firstPin, confirm: pin });
        pin = '';
        firstPin = '';
        setupStep = 'enter';
      }
    }
  }
  
  async function handleVerifyPin() {
    if (pin === savedPin) {
      haptics.success();
      resetAttemptState();
      
      try {
        const { ProactiveIndexerService } = await import('../services/proactiveIndexer');
        ProactiveIndexerService.triggerBackgroundSync();
      } catch (e) {
      }
      
      setTimeout(() => {
        onUnlock(pin);
      }, 300);
    } else {
      haptics.error();
      handleFailedAttempt();
      pin = '';
    }
  }
  
  onMount(async () => {
    if (mode === 'verify') {
      const storedPin = localStorage.getItem('elara_pin');
      if (storedPin) {
        savedPin = storedPin;
      }
      loadAttemptState();
    }
    
    passkeyAvailable = await PasskeyService.isPlatformAuthenticatorAvailable();
    passkeyEnabled = PasskeyService.isPasskeyEnabled();

    if (mode === 'verify' && passkeyEnabled && passkeyAvailable) {
      useBiometricView = true;
      setTimeout(() => triggerBiometrics(), 400);
    }
  });

  async function triggerBiometrics() {
    if (!passkeyEnabled) {
      if (passkeyAvailable) {
        const ok = await setupPasskey();
        if (ok) await authenticateWithPasskey();
      }
      return;
    }
    await authenticateWithPasskey();
  }

  onDestroy(() => {
    if (lockoutInterval) {
      clearInterval(lockoutInterval);
      lockoutInterval = null;
    }
  });

  async function handleBiometric() {
    if (!passkeyEnabled) {
      // Offer to set up passkey
      if (await setupPasskey()) {
        await authenticateWithPasskey();
      }
      return;
    }

    await authenticateWithPasskey();
  }

  async function setupPasskey(): Promise<boolean> {
    try {
      haptics.medium();
      authenticating = true;
      
      const username = 'elara_user'; // Could be customized
      await PasskeyService.registerPasskey(username);
      
      passkeyEnabled = true;
      haptics.success();
      toastStore.success('Passkey enabled! 🎉');
      return true;
      
    } catch (error) {
      console.error('❌ Passkey setup failed:', error);
      toastStore.error(error instanceof Error ? error.message : 'Failed to set up passkey');
      return false;
    } finally {
      authenticating = false;
    }
  }

  async function authenticateWithPasskey() {
    try {
      haptics.medium();
      authenticating = true;
      error = '';
      
      await PasskeyService.authenticateWithPasskey();
      
      haptics.success();
      toastStore.success('Authenticated! ✅');
      setTimeout(() => {
        // Get PIN from localStorage for passkey auth
        const storedPin = localStorage.getItem('elara_pin');
        onUnlock(storedPin || undefined);
      }, 300);
      
    } catch (error) {
      console.error('❌ Passkey authentication failed:', error);
      haptics.error();
      error = 'Authentication failed';
      toastStore.error('Authentication failed. Use PIN instead.');
    } finally {
      authenticating = false;
    }
  }
</script>

<div class="lock-screen" data-testid="screen-lock" in:fade={{ duration: 300 }}>
  <div class="lock-header">
    <div class="app-logo">🔐</div>
    <h1 class="app-name">Elara</h1>
    <p class="lock-subtitle">
      {#if mode === 'setup'}
        {setupStep === 'enter' ? 'Create your PIN' : 'Confirm your PIN'}
      {:else if lockedOut}
        Wallet temporarily locked
      {:else if showWipeConfirm}
        Maximum attempts exceeded
      {:else}
        Enter your PIN to unlock
      {/if}
    </p>
  </div>
  
  {#if showWipeConfirm}
    <div class="wipe-confirm" data-testid="wipe-confirm" in:fade={{ duration: 300 }}>
      <div class="wipe-icon">&#9888;</div>
      <h2 class="wipe-title">Too Many Failed Attempts</h2>
      <p class="wipe-description">You have entered the wrong PIN {WIPE_THRESHOLD} times. For your security, you can wipe the wallet data or wait and try again.</p>
      <div class="wipe-actions">
        <button class="wipe-btn danger" on:click={handleWipeWallet} data-testid="button-wipe-wallet">
          Wipe Wallet Data
        </button>
        <button class="wipe-btn secondary" on:click={handleDismissWipe} data-testid="button-dismiss-wipe">
          Wait & Try Again
        </button>
      </div>
    </div>
  {:else if lockedOut}
    <div class="lockout-display" data-testid="lockout-display" in:fade={{ duration: 300 }}>
      <div class="lockout-icon">&#128274;</div>
      <div class="lockout-timer" data-testid="text-lockout-timer">
        {lockoutMinutes}:{lockoutSeconds.toString().padStart(2, '0')}
      </div>
      <p class="lockout-text">Too many failed attempts. Please wait before trying again.</p>
      {#if failedAttempts >= LOCKOUT_THRESHOLD && failedAttempts < WIPE_THRESHOLD}
        <p class="lockout-warning" data-testid="text-wipe-warning">{WIPE_THRESHOLD - failedAttempts} attempts remaining before wallet wipe</p>
      {/if}
    </div>
  {:else}
    <div class="pin-display" data-testid="pin-display">
      <div class="pin-dots">
        {#each Array(6) as _, i}
          <div class="dot {pin.length > i ? 'filled' : ''}"></div>
        {/each}
      </div>
      {#if error}
        <div class="error-message" data-testid="error-message" in:fade={{ duration: 200 }}>
          {error}
        </div>
      {/if}
      {#if mode === 'verify' && failedAttempts > 0 && failedAttempts < LOCKOUT_THRESHOLD && !error}
        <div class="attempts-warning" data-testid="text-attempts-remaining" in:fade={{ duration: 200 }}>
          {attemptsRemaining} attempts remaining
        </div>
      {/if}
    </div>
  {/if}
  
  {#if mode === 'verify' && useBiometricView && !lockedOut && !showWipeConfirm}
    <div class="bio-view">
      <button
        class="bio-icon-btn {authenticating ? 'pulsing' : ''}"
        on:click={triggerBiometrics}
        disabled={authenticating}
        data-testid="button-biometric-trigger"
        aria-label="Authenticate with biometrics"
      >
        <span class="bio-icon-glyph">🔐</span>
      </button>
      <p class="bio-status-text">
        {#if authenticating}Verifying…{:else}Tap to unlock with Face ID / Touch ID{/if}
      </p>
      <button
        class="use-pin-link"
        on:click={() => useBiometricView = false}
        data-testid="button-use-pin"
      >
        Use PIN instead
      </button>
    </div>
  {:else}
    <div class="numpad">
      {#each numbers as num}
        {#if num === ''}
          <div class="numpad-spacer"></div>
        {:else}
          <button
            class="numpad-btn {num === '⌫' ? 'delete' : ''}"
            on:click={() => handleNumber(num)}
            disabled={lockedOut || showWipeConfirm}
            data-testid="pin-{num}"
          >
            {num}
          </button>
        {/if}
      {/each}
    </div>

    {#if mode === 'verify' && passkeyAvailable && passkeyEnabled && !lockedOut && !showWipeConfirm}
      <button
        class="use-bio-link"
        on:click={() => { useBiometricView = true; triggerBiometrics(); }}
        disabled={authenticating}
        data-testid="button-use-biometrics"
      >
        🔐 Use Face ID / Touch ID
      </button>
    {:else if mode === 'verify' && passkeyAvailable && !passkeyEnabled}
      <button
        class="use-bio-link secondary"
        on:click={triggerBiometrics}
        disabled={authenticating}
        data-testid="button-enable-biometrics"
      >
        ✨ Enable biometric unlock
      </button>
    {/if}
  {/if}
  
  <div class="lock-footer">
    <div class="security-note">
      🔒 Your wallet is encrypted and secure
    </div>
  </div>
</div>

<style>
  .lock-screen {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 48px 24px 24px;
    background: var(--background-primary);
    max-width: 480px;
    margin: 0 auto;
  }
  
  .lock-header {
    text-align: center;
  }
  
  .app-logo {
    font-size: 72px;
    margin-bottom: 16px;
    animation: pulse-logo 3s ease-in-out infinite;
  }
  
  @keyframes pulse-logo {
    0%, 100% {
      transform: scale(1);
      opacity: 1;
    }
    50% {
      transform: scale(1.05);
      opacity: 0.9;
    }
  }
  
  .app-name {
    font-size: 36px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 8px 0;
    background: linear-gradient(135deg, var(--accent), var(--primary));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }
  
  .lock-subtitle {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0;
  }
  
  .pin-display {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    margin: 48px 0;
  }
  
  .pin-dots {
    display: flex;
    gap: 16px;
  }
  
  .dot {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.1);
    border: 2px solid rgba(255, 255, 255, 0.2);
    transition: all 0.2s ease;
  }
  
  .dot.filled {
    background: var(--accent);
    border-color: var(--accent);
    box-shadow: 0 0 12px rgba(0, 240, 255, 0.5);
  }
  
  .error-message {
    color: var(--danger);
    font-size: 14px;
    font-weight: 600;
  }

  .attempts-warning {
    color: var(--warning, #f59e0b);
    font-size: 13px;
    font-weight: 500;
  }

  .lockout-display {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    margin: 48px 0;
    padding: 24px;
  }

  .lockout-icon {
    font-size: 48px;
  }

  .lockout-timer {
    font-size: 48px;
    font-weight: 700;
    color: var(--danger, #ef4444);
    font-variant-numeric: tabular-nums;
  }

  .lockout-text {
    font-size: 14px;
    color: var(--text-secondary);
    text-align: center;
    margin: 0;
  }

  .lockout-warning {
    font-size: 12px;
    color: var(--warning, #f59e0b);
    text-align: center;
    margin: 8px 0 0 0;
    font-weight: 600;
  }

  .wipe-confirm {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    margin: 48px 0;
    padding: 24px;
    background: rgba(239, 68, 68, 0.08);
    border: 1px solid rgba(239, 68, 68, 0.3);
    border-radius: 16px;
    max-width: 320px;
  }

  .wipe-icon {
    font-size: 48px;
    color: var(--danger, #ef4444);
  }

  .wipe-title {
    font-size: 18px;
    font-weight: 700;
    color: var(--danger, #ef4444);
    margin: 0;
  }

  .wipe-description {
    font-size: 13px;
    color: var(--text-secondary);
    text-align: center;
    margin: 0;
    line-height: 1.5;
  }

  .wipe-actions {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    margin-top: 8px;
  }

  .wipe-btn {
    width: 100%;
    padding: 14px;
    border-radius: 12px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    border: none;
    transition: all 0.2s ease;
  }

  .wipe-btn.danger {
    background: var(--danger, #ef4444);
    color: white;
  }

  .wipe-btn.danger:hover {
    opacity: 0.9;
  }

  .wipe-btn.secondary {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.2);
    color: var(--text-primary);
  }

  .wipe-btn.secondary:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  
  .numpad {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
    width: 100%;
    max-width: 300px;
  }
  
  .numpad-btn {
    width: 100%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: var(--text-primary);
    font-size: 24px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s ease;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  
  .numpad-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    transform: scale(1.05);
  }
  
  .numpad-btn:active {
    transform: scale(0.95);
    background: var(--accent);
  }
  
  .numpad-btn:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  .numpad-btn:disabled:hover {
    background: rgba(255, 255, 255, 0.05);
    transform: none;
  }

  .numpad-btn.delete {
    font-size: 28px;
    color: var(--text-secondary);
  }
  
  .numpad-spacer {
    aspect-ratio: 1;
  }
  
  .bio-view {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    padding: 32px 0 16px;
  }

  .bio-icon-btn {
    width: 100px;
    height: 100px;
    border-radius: 50%;
    background: rgba(0, 240, 255, 0.06);
    border: 2px solid rgba(0, 240, 255, 0.25);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    box-shadow: 0 0 32px rgba(0, 240, 255, 0.08);
  }

  .bio-icon-btn:hover:not(:disabled) {
    background: rgba(0, 240, 255, 0.12);
    border-color: rgba(0, 240, 255, 0.5);
    box-shadow: 0 0 40px rgba(0, 240, 255, 0.2);
    transform: scale(1.04);
  }

  .bio-icon-btn:disabled {
    opacity: 0.7;
    cursor: not-allowed;
  }

  .bio-icon-btn.pulsing {
    animation: bio-pulse 1.4s ease-in-out infinite;
  }

  @keyframes bio-pulse {
    0%, 100% { box-shadow: 0 0 32px rgba(0, 240, 255, 0.1); transform: scale(1); }
    50% { box-shadow: 0 0 56px rgba(0, 240, 255, 0.35); transform: scale(1.06); }
  }

  .bio-icon-glyph {
    font-size: 48px;
  }

  .bio-status-text {
    font-size: 14px;
    color: var(--text-secondary);
    text-align: center;
    margin: 0;
  }

  .use-pin-link {
    background: none;
    border: none;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: var(--accent, #00f0ff);
    padding: 8px 16px;
    border-radius: 8px;
    transition: opacity 0.2s;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .use-pin-link:hover {
    opacity: 0.75;
  }

  .use-bio-link {
    margin-top: 16px;
    background: none;
    border: 1px solid rgba(0, 240, 255, 0.25);
    border-radius: 12px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: var(--accent, #00f0ff);
    padding: 10px 24px;
    transition: all 0.2s ease;
  }

  .use-bio-link:hover:not(:disabled) {
    background: rgba(0, 240, 255, 0.06);
    border-color: rgba(0, 240, 255, 0.5);
  }

  .use-bio-link.secondary {
    color: var(--text-secondary);
    border-color: rgba(255, 255, 255, 0.12);
  }

  .use-bio-link:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  
  .lock-footer {
    margin-top: 32px;
  }
  
  .security-note {
    font-size: 12px;
    color: var(--text-tertiary);
    text-align: center;
  }

  @media (max-width: 380px) {
    .lock-screen {
      padding: 32px 16px 16px;
    }

    .numpad {
      max-width: 260px;
      gap: 12px;
    }

    .numpad-btn {
      font-size: 22px;
    }

    .numpad-btn.delete {
      font-size: 24px;
    }
  }
</style>
