<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { fade, slide, scale } from 'svelte/transition';
  import { haptics } from '../utils/haptics';
  import { WalletStorageService, type WalletData } from '../utils/walletStorage';
  import { walletStore } from '../stores/walletStore';
  import { toastStore } from '../stores/toastStore';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';

  export let onSelectWallet: (walletId: string) => void;
  export let onCreateWallet: () => void;
  export let onImportWallet: () => void;

  let wallets: WalletData[] = [];
  let activeWalletId: string | null = null;
  let showDeleteConfirm = false;
  let walletToDelete: string | null = null;
  let switching: string | null = null;

  async function loadWallets() {
    wallets = await WalletStorageService.getAllWallets();
    const activeWallet = await WalletStorageService.getActiveWallet();
    activeWalletId = activeWallet?.id || null;
  }

  loadWallets();

  async function handleSelectWallet(walletId: string) {
    if (walletId === activeWalletId) {
      haptics.light();
      onSelectWallet(walletId);
      return;
    }
    haptics.medium();
    switching = walletId;
    await WalletStorageService.setActiveWallet(walletId);
    await walletStore.refresh();
    switching = null;
    toastStore.success('Wallet switched ✅');
    onSelectWallet(walletId);
  }

  function handleCreateNew() {
    haptics.medium();
    onCreateWallet();
  }

  function handleImport() {
    haptics.medium();
    onImportWallet();
  }

  function handleDeleteWallet(walletId: string) {
    haptics.medium();
    walletToDelete = walletId;
    showDeleteConfirm = true;
  }

  async function confirmDelete() {
    if (!walletToDelete) return;
    haptics.success();
    const success = await WalletStorageService.deleteWallet(walletToDelete);
    if (success) {
      toastStore.success('Wallet deleted');
      await loadWallets();
    } else {
      toastStore.error('Failed to delete wallet');
    }
    showDeleteConfirm = false;
    walletToDelete = null;
  }

  function cancelDelete() {
    haptics.light();
    showDeleteConfirm = false;
    walletToDelete = null;
  }

  function formatDate(timestamp: number): string {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
  }

  function getWalletType(wallet: WalletData): { label: string; icon: string; desc: string } {
    if (wallet.walletType === 'watch') return { label: 'Watch-Only', icon: '👁', desc: 'View balances, no sending' };
    if (wallet.walletType === 'hd') return { label: 'HD Wallet', icon: '🔑', desc: 'Full recovery phrase backup' };
    return { label: 'Lightning', icon: '⚡', desc: 'Fast single-address wallet' };
  }

  function toRoman(n: number): string {
    const vals = [10, 9, 5, 4, 1];
    const syms = ['X', 'IX', 'V', 'IV', 'I'];
    let result = '';
    for (let i = 0; i < vals.length; i++) {
      while (n >= vals[i]) { result += syms[i]; n -= vals[i]; }
    }
    return result;
  }

  function getWalletIndex(wallet: WalletData): string {
    return toRoman(wallets.indexOf(wallet) + 1);
  }

  let spotX = 50;
  let spotY = 28;

  function handlePointerMove(e: PointerEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    spotX = ((e.clientX - rect.left) / rect.width) * 100;
    spotY = ((e.clientY - rect.top) / rect.height) * 100;
  }
</script>

<div class="wallet-manager" data-testid="screen-wallet-manager" on:pointermove={handlePointerMove}>
  <HoneycombBackground />

  <!-- Aceternity spotlight -->
  <div
    class="spotlight"
    style="background: radial-gradient(700px circle at {spotX}% {spotY}%, rgba(255,215,0,0.13) 0%, rgba(255,165,0,0.07) 28%, rgba(180,120,255,0.04) 50%, transparent 68%);"
  ></div>

  <!-- Ambient lift gradient -->
  <div class="ambient-lift"></div>

  <!-- Header -->
  <div class="manager-header">
    <div class="header-icon">👛</div>
    <h1 class="manager-title">My Accounts</h1>
    <p class="manager-subtitle">
      {#if wallets.length === 0}
        Set up your first wallet to begin
      {:else if wallets.length === 1}
        1 wallet — tap it to open your account
      {:else}
        {wallets.length} wallets — tap one to switch accounts
      {/if}
    </p>
  </div>

  <!-- Instruction banner — only shown when there are multiple wallets -->
  {#if wallets.length > 1}
    <div class="tip-banner" in:fade={{ duration: 300 }}>
      <span class="tip-icon">💡</span>
      <span class="tip-text">
        Tap any wallet below to make it your <strong>active account</strong>. Your active wallet is used for all sends, receives, and balance checks.
      </span>
    </div>
  {/if}

  <!-- Wallet list -->
  <div class="wallets-list">
    {#each wallets as wallet (wallet.id)}
      {@const type = getWalletType(wallet)}
      {@const isActive = wallet.id === activeWalletId}
      {@const isSwitching = switching === wallet.id}

      <div
        class="wallet-card {isActive ? 'active' : 'inactive'}"
        in:slide={{ duration: 280 }}
        data-testid="wallet-card-{wallet.id}"
      >
        <!-- Main tap area -->
        <button
          class="wallet-select"
          on:click={() => handleSelectWallet(wallet.id)}
          disabled={isSwitching}
          data-testid="button-select-wallet-{wallet.id}"
        >
          <!-- Left: status ring + number -->
          <div class="wallet-avatar {isActive ? 'avatar-active' : 'avatar-inactive'}">
            {#if isActive}
              <span class="avatar-check">✓</span>
            {:else if isSwitching}
              <span class="avatar-spinner">⟳</span>
            {:else}
              <span class="avatar-num">{getWalletIndex(wallet)}</span>
            {/if}
          </div>

          <!-- Centre: wallet info -->
          <div class="wallet-info">
            <div class="wallet-name-row">
              <span class="wallet-label">{wallet.label}</span>
              {#if isActive}
                <span class="active-pill">● ACTIVE</span>
              {/if}
            </div>

            <!-- Type badge -->
            <div class="type-badge">
              <span class="type-icon">{type.icon}</span>
              <span class="type-label">{type.label}</span>
              <span class="type-sep">·</span>
              <span class="type-desc">{type.desc}</span>
            </div>

            <!-- Addresses -->
            <div class="wallet-addresses">
              <div class="addr-row">
                <span class="addr-coin">₿</span>
                <span class="addr-val">{wallet.btc.address.slice(0, 12)}…{wallet.btc.address.slice(-6)}</span>
              </div>
              <div class="addr-row">
                <img src="/assets/itc-icon.png" alt="ITC" class="addr-coin-img" />
                <span class="addr-val">{wallet.itc.address.slice(0, 12)}…{wallet.itc.address.slice(-6)}</span>
              </div>
            </div>

            <!-- Created date + tap hint -->
            <div class="wallet-footer">
              <span class="wallet-date">Created {formatDate(wallet.createdAt)}</span>
              {#if isActive}
                <span class="tap-hint open-hint">Open wallet →</span>
              {:else}
                <span class="tap-hint">Tap to activate →</span>
              {/if}
            </div>
          </div>

          <!-- Right: chevron -->
          <div class="card-chevron">›</div>
        </button>

        <!-- Delete button -->
        <button
          class="delete-btn"
          on:click={() => handleDeleteWallet(wallet.id)}
          data-testid="button-delete-{wallet.id}"
          aria-label="Delete wallet"
        >
          🗑
        </button>
      </div>
    {/each}

    <!-- Empty state -->
    {#if wallets.length === 0}
      <div class="empty-state" in:fade={{ duration: 300 }}>
        <div class="empty-icon">👛</div>
        <h2 class="empty-title">No wallets yet</h2>
        <p class="empty-text">
          Create a new wallet to generate fresh Bitcoin and Interchained addresses,<br>
          or import an existing one using your recovery phrase.
        </p>

        <div class="empty-steps">
          <div class="step">
            <span class="step-num">1</span>
            <span class="step-text">Tap <strong>Create New Wallet</strong> below</span>
          </div>
          <div class="step">
            <span class="step-num">2</span>
            <span class="step-text">Back up your recovery phrase</span>
          </div>
          <div class="step">
            <span class="step-num">3</span>
            <span class="step-text">Your wallet appears here — tap to open</span>
          </div>
        </div>
      </div>
    {/if}
  </div>

  <!-- Action buttons -->
  <div class="action-buttons">
    <button
      class="action-btn primary"
      on:click={handleCreateNew}
      data-testid="button-create-wallet"
    >
      <span class="btn-icon">✦</span>
      <div class="btn-text">
        <span class="btn-title">Create New Wallet</span>
        <span class="btn-sub">Fresh BTC + ITC addresses</span>
      </div>
      <span class="btn-arrow">›</span>
    </button>

    <button
      class="action-btn secondary"
      on:click={handleImport}
      data-testid="button-import-wallet"
    >
      <span class="btn-icon">⬆</span>
      <div class="btn-text">
        <span class="btn-title">Import Existing Wallet</span>
        <span class="btn-sub">Use a recovery phrase or WIF key</span>
      </div>
      <span class="btn-arrow">›</span>
    </button>
  </div>
</div>

<!-- Delete confirmation modal -->
{#if showDeleteConfirm}
  <div class="modal-overlay" in:fade={{ duration: 200 }} on:click={cancelDelete}>
    <div class="modal" in:scale={{ duration: 220, start: 0.92 }} on:click|stopPropagation>
      <div class="modal-icon">⚠️</div>
      <h2 class="modal-title">Delete This Wallet?</h2>
      <p class="modal-text">
        This is permanent. If you haven't backed up your <strong>recovery phrase</strong>, your funds will be unrecoverable.
      </p>
      <div class="modal-actions">
        <button class="modal-btn cancel" on:click={cancelDelete} data-testid="button-cancel-delete">
          Keep it
        </button>
        <button class="modal-btn danger" on:click={confirmDelete} data-testid="button-confirm-delete">
          Delete
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* ── Page wrapper ── */
  .wallet-manager {
    min-height: 100vh;
    padding: 28px 20px 32px;
    background: var(--background-primary, #0A0E1A);
    max-width: 480px;
    margin: 0 auto;
    position: relative;
    z-index: 1;
  }

  /* ── Aceternity spotlight ── */
  .spotlight {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
    transition: background 0.08s ease;
  }

  /* ── Ambient lift ── */
  .ambient-lift {
    position: fixed;
    top: -120px;
    left: 50%;
    transform: translateX(-50%);
    width: 140%;
    height: 520px;
    pointer-events: none;
    z-index: 0;
    background: radial-gradient(
      ellipse at 50% 0%,
      rgba(255, 230, 140, 0.11) 0%,
      rgba(255, 200, 80, 0.06) 35%,
      transparent 70%
    );
    animation: ambient-pulse 6s ease-in-out infinite;
  }

  @keyframes ambient-pulse {
    0%, 100% { opacity: 0.75; }
    50%       { opacity: 1; }
  }

  /* ── Header ── */
  .manager-header {
    text-align: center;
    margin-bottom: 24px;
    position: relative;
    z-index: 2;
  }

  .header-icon {
    font-size: 44px;
    margin-bottom: 10px;
  }

  .manager-title {
    font-size: 28px;
    font-weight: 700;
    margin: 0 0 6px;
    background: linear-gradient(135deg, #FFD700, #00F0FF);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .manager-subtitle {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.85);
    margin: 0;
  }

  /* ── Tip banner ── */
  .tip-banner {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    background: rgba(255, 215, 0, 0.07);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 12px;
    padding: 12px 14px;
    margin-bottom: 20px;
    position: relative;
    z-index: 2;
  }

  .tip-icon {
    font-size: 16px;
    flex-shrink: 0;
    margin-top: 1px;
  }

  .tip-text {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.7);
    line-height: 1.5;
  }

  .tip-text strong {
    color: #FFD700;
  }

  /* ── Wallet list ── */
  .wallets-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 28px;
  }

  /* ── Wallet card ── */
  .wallet-card {
    border-radius: 18px;
    display: flex;
    align-items: stretch;
    gap: 0;
    position: relative;
    transition: transform 0.15s ease, box-shadow 0.15s ease;
    overflow: hidden;
  }

  .wallet-card.active {
    background: linear-gradient(
      135deg,
      rgba(255, 0, 128, 0.07) 0%,
      rgba(255, 215, 0, 0.09) 25%,
      rgba(0, 240, 255, 0.07) 55%,
      rgba(124, 58, 237, 0.07) 100%
    );
    background-size: 300% 300%;
    border: 1.5px solid rgba(255, 215, 0, 0.7);
    animation: holo-bg 7s ease infinite,
               holo-border 4s ease infinite,
               holo-glow 4s ease infinite;
  }

  .wallet-card.active::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 18px;
    background: linear-gradient(
      105deg,
      transparent 35%,
      rgba(255, 255, 255, 0.07) 48%,
      rgba(255, 255, 255, 0.12) 50%,
      rgba(255, 255, 255, 0.07) 52%,
      transparent 65%
    );
    background-size: 250% 100%;
    animation: holo-shimmer 3.5s ease-in-out infinite;
    pointer-events: none;
    z-index: 1;
  }

  @keyframes holo-bg {
    0%   { background-position: 0% 50%; }
    50%  { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }

  @keyframes holo-border {
    0%, 100% { border-color: rgba(255, 215, 0, 0.75); }
    25%       { border-color: rgba(0, 240, 255, 0.75); }
    50%       { border-color: rgba(255, 80, 180, 0.65); }
    75%       { border-color: rgba(140, 80, 255, 0.75); }
  }

  @keyframes holo-glow {
    0%, 100% { box-shadow: 0 0 28px rgba(255, 215, 0, 0.28),  0 4px 20px rgba(0, 0, 0, 0.5); }
    25%       { box-shadow: 0 0 28px rgba(0, 240, 255, 0.28),  0 4px 20px rgba(0, 0, 0, 0.5); }
    50%       { box-shadow: 0 0 28px rgba(255, 80, 180, 0.22), 0 4px 20px rgba(0, 0, 0, 0.5); }
    75%       { box-shadow: 0 0 28px rgba(140, 80, 255, 0.28), 0 4px 20px rgba(0, 0, 0, 0.5); }
  }

  @keyframes holo-shimmer {
    0%   { background-position: -100% 0; }
    60%  { background-position: 200% 0; }
    100% { background-position: 200% 0; }
  }

  .wallet-card.inactive {
    background: rgba(255, 255, 255, 0.04);
    border: 1.5px solid rgba(255, 255, 255, 0.1);
  }

  .wallet-card.inactive:active {
    transform: scale(0.985);
  }

  /* ── Select button ── */
  .wallet-select {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 14px;
    background: none;
    border: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
    padding: 16px 0 16px 16px;
  }

  .wallet-select:disabled {
    cursor: default;
  }

  /* ── Avatar circle ── */
  .wallet-avatar {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    font-size: 20px;
    font-weight: 700;
  }

  .avatar-active {
    background: linear-gradient(135deg, #FFD700, #FFA500);
    box-shadow: 0 0 16px rgba(255, 215, 0, 0.5);
    color: #0A0E1A;
  }

  .avatar-inactive {
    background: rgba(255, 255, 255, 0.08);
    border: 1.5px solid rgba(255, 255, 255, 0.15);
    color: rgba(255, 255, 255, 0.6);
    font-size: 15px;
  }

  .avatar-check   { font-size: 22px; }
  .avatar-num     { font-size: 15px; font-weight: 700; }
  .avatar-spinner { display: inline-block; animation: spin 1s linear infinite; }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  /* ── Wallet info ── */
  .wallet-info {
    flex: 1;
    min-width: 0;
  }

  .wallet-name-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 5px;
  }

  .wallet-label {
    font-size: 16px;
    font-weight: 700;
    color: #fff;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .active-pill {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: #FFD700;
    background: rgba(255, 215, 0, 0.15);
    border: 1px solid rgba(255, 215, 0, 0.35);
    border-radius: 20px;
    padding: 2px 8px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  /* ── Type badge ── */
  .type-badge {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 8px;
  }

  .type-icon  { font-size: 12px; }

  .type-label {
    font-size: 11px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.75);
  }

  .type-sep {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.3);
  }

  .type-desc {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.4);
  }

  /* ── Addresses ── */
  .wallet-addresses {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-bottom: 8px;
  }

  .addr-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .addr-coin-img {
    width: 13px;
    height: 13px;
    border-radius: 50%;
    object-fit: cover;
    flex-shrink: 0;
  }

  .addr-coin {
    font-size: 11px;
    width: 14px;
    flex-shrink: 0;
  }

  .addr-val {
    font-size: 10px;
    font-family: 'Courier New', monospace;
    color: rgba(255, 255, 255, 0.4);
    letter-spacing: 0.02em;
  }

  /* ── Footer row ── */
  .wallet-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .wallet-date {
    font-size: 10px;
    color: rgba(255, 255, 255, 0.3);
  }

  .tap-hint {
    font-size: 11px;
    font-weight: 600;
    color: #00F0FF;
    opacity: 0.8;
  }

  .open-hint {
    color: #FFD700;
    opacity: 0.9;
  }

  /* ── Chevron ── */
  .card-chevron {
    font-size: 26px;
    color: rgba(255, 255, 255, 0.25);
    padding: 0 14px 0 4px;
    display: flex;
    align-items: center;
    align-self: center;
    line-height: 1;
  }

  /* ── Delete button ── */
  .delete-btn {
    background: rgba(255, 59, 48, 0.08);
    border: none;
    border-left: 1px solid rgba(255, 59, 48, 0.15);
    width: 48px;
    font-size: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.2s;
    flex-shrink: 0;
  }

  .delete-btn:active {
    background: rgba(255, 59, 48, 0.22);
  }

  /* ── Empty state ── */
  .empty-state {
    text-align: center;
    padding: 40px 16px 24px;
  }

  .empty-icon {
    font-size: 64px;
    margin-bottom: 16px;
    opacity: 0.5;
  }

  .empty-title {
    font-size: 22px;
    font-weight: 700;
    color: #fff;
    margin: 0 0 10px;
  }

  .empty-text {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.5);
    line-height: 1.6;
    margin: 0 0 28px;
  }

  .empty-steps {
    display: flex;
    flex-direction: column;
    gap: 12px;
    text-align: left;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 14px;
    padding: 18px;
  }

  .step {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .step-num {
    width: 26px;
    height: 26px;
    background: rgba(255, 215, 0, 0.15);
    border: 1px solid rgba(255, 215, 0, 0.35);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    color: #FFD700;
    flex-shrink: 0;
  }

  .step-text {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.65);
    line-height: 1.4;
  }

  .step-text strong {
    color: #fff;
  }

  /* ── Action buttons ── */
  .action-buttons {
    display: flex;
    flex-direction: column;
    gap: 14px;
    position: relative;
    z-index: 10;
  }

  .action-btn {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 20px 22px;
    border-radius: 18px;
    cursor: pointer;
    transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
    text-align: left;
    width: 100%;
  }

  .action-btn:active {
    transform: scale(0.97);
  }

  /* ── Primary: bold gold tile ── */
  .action-btn.primary {
    background: linear-gradient(135deg, #FFD700 0%, #FFA500 60%, #FF8C00 100%);
    border: none;
    color: #0A0808;
    box-shadow:
      0 0 0 1px rgba(255, 215, 0, 0.5),
      0 6px 32px rgba(255, 165, 0, 0.55),
      0 2px 8px rgba(0, 0, 0, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.35);
  }

  .action-btn.primary:hover {
    filter: brightness(1.08);
    box-shadow:
      0 0 0 1px rgba(255, 215, 0, 0.7),
      0 8px 40px rgba(255, 165, 0, 0.7),
      0 2px 8px rgba(0, 0, 0, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.35);
  }

  /* ── Secondary: deep teal-dark tile with gold accent border ── */
  .action-btn.secondary {
    background: linear-gradient(135deg, #0F1E2E 0%, #1A2A3A 100%);
    border: 1.5px solid rgba(0, 200, 220, 0.55);
    color: #E0F8FF;
    box-shadow:
      0 0 0 1px rgba(0, 200, 220, 0.15),
      0 6px 28px rgba(0, 0, 0, 0.5),
      inset 0 1px 0 rgba(0, 240, 255, 0.08);
  }

  .action-btn.secondary:hover {
    border-color: rgba(0, 240, 255, 0.8);
    box-shadow:
      0 0 0 1px rgba(0, 240, 255, 0.2),
      0 8px 32px rgba(0, 200, 220, 0.25),
      inset 0 1px 0 rgba(0, 240, 255, 0.12);
  }

  .btn-icon {
    font-size: 26px;
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 12px;
  }

  .action-btn.primary .btn-icon {
    background: rgba(0, 0, 0, 0.15);
  }

  .action-btn.secondary .btn-icon {
    background: rgba(0, 240, 255, 0.1);
    color: #00F0FF;
  }

  .btn-text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 1;
  }

  .btn-title {
    font-size: 16px;
    font-weight: 800;
    color: inherit;
    letter-spacing: -0.01em;
  }

  .btn-sub {
    font-size: 12px;
    font-weight: 500;
    opacity: 0.75;
  }

  .btn-arrow {
    font-size: 28px;
    line-height: 1;
    flex-shrink: 0;
    opacity: 0.6;
  }

  .action-btn.primary .btn-arrow {
    color: rgba(0, 0, 0, 0.5);
  }

  .action-btn.secondary .btn-arrow {
    color: #00F0FF;
    opacity: 0.7;
  }

  /* ── Delete modal ── */
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.82);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  }

  .modal {
    background: #12172A;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 22px;
    padding: 32px 24px;
    max-width: 340px;
    width: 100%;
    text-align: center;
  }

  .modal-icon {
    font-size: 40px;
    margin-bottom: 12px;
  }

  .modal-title {
    font-size: 20px;
    font-weight: 700;
    color: #fff;
    margin: 0 0 10px;
  }

  .modal-text {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.6);
    margin: 0 0 24px;
    line-height: 1.6;
  }

  .modal-text strong {
    color: #fff;
  }

  .modal-actions {
    display: flex;
    gap: 12px;
  }

  .modal-btn {
    flex: 1;
    padding: 13px 16px;
    border-radius: 12px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.15s;
  }

  .modal-btn:active {
    opacity: 0.8;
  }

  .modal-btn.cancel {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: #fff;
  }

  .modal-btn.danger {
    background: #FF3B30;
    border: none;
    color: #fff;
  }
</style>
