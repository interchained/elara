<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { Wallet, History } from 'lucide-svelte';
  import OracleOrb from './OracleOrb.svelte';

  export let currentScreen: string;
  export let onNavigate: (screen: string) => void;
  export let preWallet: boolean = false;

  $: orbActive     = currentScreen === 'malachi';
  $: dashActive    = currentScreen === 'dashboard';
  $: historyActive = currentScreen === 'history';
</script>

<nav class="bottom-nav" class:pre-wallet={preWallet} data-testid="bottom-nav">

  <!-- ── Portfolio (hidden pre-wallet) ── -->
  {#if !preWallet}
  <button
    class="nav-item"
    class:active={dashActive}
    style="--nr:255,215,0; --nc:#FFD700;"
    on:click={() => onNavigate('dashboard')}
    data-testid="nav-dashboard"
  >
    <div class="capsule"></div>
    <div class="ni-icon"><Wallet size={21} strokeWidth={2} /></div>
    <span class="ni-label">Portfolio</span>
  </button>
  {/if}

  <!-- ═══ ORACLE ORB ═══ -->
  <div class="orb-zone">
    <div class="orb-pool" class:lit={orbActive}></div>
    <div class="orb-float">
      <OracleOrb active={orbActive} onClick={() => onNavigate('malachi')} />
    </div>
  </div>

  <!-- ── History (hidden pre-wallet) ── -->
  {#if !preWallet}
  <button
    class="nav-item"
    class:active={historyActive}
    style="--nr:180,120,255; --nc:#B478FF;"
    on:click={() => onNavigate('history')}
    data-testid="nav-history"
  >
    <div class="capsule"></div>
    <div class="ni-icon"><History size={21} strokeWidth={2} /></div>
    <span class="ni-label">History</span>
  </button>
  {/if}

</nav>

<style>
  /* ════════════════════════════
     NAV SHELL
  ════════════════════════════ */
  .bottom-nav {
    width: 100%;
    flex-shrink: 0;
    display: flex;
    justify-content: space-around;
    align-items: flex-end;
    height: calc(72px + env(safe-area-inset-bottom));
    padding-bottom: max(4px, env(safe-area-inset-bottom));
    padding-left: 16px;
    padding-right: 16px;

    /* Deep luxury black — matches dashboard tile DNA */
    background:
      radial-gradient(ellipse 60% 100% at 50% 100%, rgba(255,185,0,0.04) 0%, transparent 100%),
      linear-gradient(180deg, rgba(5,5,16,0.97) 0%, rgba(2,2,8,0.99) 100%);
    backdrop-filter: blur(48px) saturate(1.5);
    -webkit-backdrop-filter: blur(48px) saturate(1.5);

    /* Top border: gold arc fading to edges */
    border-top: 1px solid transparent;
    border-image: linear-gradient(
      to right,
      transparent 0%,
      rgba(255,215,0,0.08) 15%,
      rgba(255,215,0,0.45) 50%,
      rgba(255,215,0,0.08) 85%,
      transparent 100%
    ) 1;

    box-shadow:
      0 -1px 0 rgba(255,215,0,0.05),
      0 -32px 48px rgba(0,0,0,0.7);

    overflow: visible;
  }

  /* ════════════════════════════
     NAV ITEMS
  ════════════════════════════ */
  .nav-item {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    width: 76px;
    height: 56px;
    border: none;
    background: transparent;
    padding: 0;
    cursor: pointer;
    border-radius: 18px;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    flex-shrink: 0;
    transition: transform 0.14s ease;
  }
  .nav-item:active { transform: scale(0.87); }

  /* ── Glow capsule — the active container ── */
  .capsule {
    position: absolute;
    inset: 0;
    border-radius: 18px;
    border: 1.5px solid rgba(var(--nr), 0);
    background: rgba(var(--nr), 0);
    box-shadow: none;
    transition:
      background 0.3s ease,
      border-color 0.3s ease,
      box-shadow 0.3s ease;
    pointer-events: none;
  }
  .nav-item.active .capsule {
    background:
      radial-gradient(ellipse at 50% 0%, rgba(var(--nr), 0.14) 0%, transparent 70%),
      rgba(var(--nr), 0.06);
    border-color: rgba(var(--nr), 0.28);
    box-shadow:
      0 0 16px rgba(var(--nr), 0.15),
      0 0 32px rgba(var(--nr), 0.08),
      inset 0 1px 0 rgba(var(--nr), 0.18);
  }

  /* ── Icon ── */
  .ni-icon {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: rgba(255,255,255,0.26);
    transition:
      color 0.25s ease,
      filter 0.25s ease,
      transform 0.25s cubic-bezier(0.34,1.56,0.64,1);
  }
  .nav-item.active .ni-icon {
    color: var(--nc);
    filter:
      drop-shadow(0 0 6px rgba(var(--nr), 0.9))
      drop-shadow(0 0 14px rgba(var(--nr), 0.5));
    transform: translateY(-1px);
  }

  /* ── Label ── */
  .ni-label {
    position: relative;
    z-index: 1;
    font-size: 9.5px;
    font-weight: 800;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    line-height: 1;
    color: rgba(255,255,255,0.20);
    transition: color 0.25s ease;
  }
  .nav-item.active .ni-label {
    color: rgba(var(--nr), 0.85);
  }

  /* ════════════════════════════
     ORB ZONE
  ════════════════════════════ */
  .orb-zone {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    width: 78px;
    height: 76px;
    flex-shrink: 0;
    overflow: visible;
    padding-bottom: 0px;
  }

  /* Warm light cast from the orb onto the nav surface */
  .orb-pool {
    position: absolute;
    bottom: 2px;
    left: 50%;
    transform: translateX(-50%);
    width: 68px;
    height: 10px;
    border-radius: 50%;
    background: radial-gradient(ellipse, rgba(255,200,30,0.30) 0%, transparent 70%);
    filter: blur(8px);
    opacity: 0.65;
    transition: opacity 0.45s ease;
    pointer-events: none;
  }
  .orb-pool.lit { opacity: 1; }

  /* Gentle float */
  .orb-float {
    animation: orb-float 5s ease-in-out infinite;
    display: flex;
  }
  @keyframes orb-float {
    0%,100% { transform: translateY(0px);  }
    40%     { transform: translateY(-8px); }
    70%     { transform: translateY(-5px); }
  }

  /* Pre-wallet: center the orb, hide flanking slots */
  .bottom-nav.pre-wallet {
    justify-content: center;
  }

  @media (min-width: 600px) {
    :global(.android-skin) .bottom-nav {
      max-width: 500px;
      margin: 0 auto;
      border-radius: 20px 20px 0 0;
      border-left: 1px solid rgba(255, 255, 255, 0.04);
      border-right: 1px solid rgba(255, 255, 255, 0.04);
    }
  }
</style>
