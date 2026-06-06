<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  export let active = false;
  export let onClick: () => void = () => {};

  let alive = false;

  function onDown() { alive = true; }
  function onUp()   { alive = false; }
</script>

<button
  class="orb"
  class:active
  class:alive
  on:click={onClick}
  on:pointerdown={onDown}
  on:pointerup={onUp}
  on:pointerleave={onUp}
  aria-label="Oracle — open Malachi"
  data-testid="nav-orb"
>
  <!-- 1. Void core — deep dark interior -->
  <div class="l void"></div>

  <!-- 2. Gas nebula — gold/amber swirling plasma -->
  <div class="l gas-a"></div>
  <div class="l gas-b"></div>

  <!-- 3. Wire lattice — particle grid texture -->
  <div class="l lattice"></div>

  <!-- 4. Pearl shell — luminous translucent skin -->
  <div class="l pearl"></div>

  <!-- 5. Holographic rim — chromatic iridescent edge -->
  <div class="l holo"></div>

  <!-- 6. Specular gloss — top-left glass highlight -->
  <div class="l gloss"></div>

  <!-- 7. Core star — breathing center light -->
  <div class="core"></div>
</button>

<style>
  /* ═══════════════════════════════════════
     ORB SHELL — organic breathing container
  ═══════════════════════════════════════ */
  .orb {
    position: relative;
    width: 64px;
    height: 64px;
    border: none;
    background: none;
    cursor: pointer;
    padding: 0;
    border-radius: 50%;
    overflow: hidden;
    animation: breathe 8s ease-in-out infinite;
    transition: transform 0.12s ease;
    -webkit-tap-highlight-color: transparent;
    /* outer glow ambient */
    box-shadow:
      0 0 20px rgba(255, 195, 30, 0.18),
      0 0 50px rgba(255, 165, 0, 0.1),
      0 8px 24px rgba(0, 0, 0, 0.6);
  }

  /* Living breathe — organic blob morph */
  @keyframes breathe {
    0%   { border-radius: 50%;                                               }
    12%  { border-radius: 46% 54% 56% 44% / 50% 44% 56% 50%;               }
    27%  { border-radius: 54% 46% 44% 56% / 46% 56% 44% 54%;               }
    45%  { border-radius: 48% 52% 58% 42% / 54% 42% 58% 46%;               }
    60%  { border-radius: 56% 44% 46% 54% / 44% 56% 44% 56%; transform: scale(1.025); }
    78%  { border-radius: 44% 56% 52% 48% / 56% 46% 54% 44%;               }
    100% { border-radius: 50%;                                               }
  }

  /* Touch — emote: pulse + flush alive */
  .orb.alive {
    animation-play-state: paused;
    transform: scale(0.90);
    box-shadow:
      0 0 32px rgba(255, 210, 0, 0.55),
      0 0 70px rgba(255, 165, 0, 0.3),
      0 0 0 2px rgba(255, 215, 0, 0.4);
  }

  /* Active (Malachi screen open) */
  .orb.active {
    box-shadow:
      0 0 28px rgba(255, 210, 0, 0.45),
      0 0 60px rgba(255, 165, 0, 0.22),
      0 0 0 1.5px rgba(255, 215, 0, 0.5);
  }

  /* Shared layer base */
  .l {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }

  /* ═══════════════
     LAYER 1: VOID
  ═══════════════ */
  .void {
    background: radial-gradient(
      ellipse at 42% 38%,
      #1f0d30 0%,
      #0e0518 28%,
      #060210 55%,
      #020107 82%,
      #010005 100%
    );
  }

  /* ═══════════════
     LAYER 2: GAS A — main gold plasma, CW
  ═══════════════ */
  .gas-a {
    background: conic-gradient(
      from 0deg at 58% 42%,
      transparent          0deg,
      rgba(255,175,0,0.30) 35deg,
      rgba(255,110,0,0.18) 75deg,
      rgba(255,215,0,0.24) 115deg,
      transparent          170deg,
      rgba(200,90,0,0.14)  230deg,
      rgba(255,180,20,0.20) 280deg,
      transparent          330deg,
      rgba(255,160,0,0.22) 355deg,
      transparent          360deg
    );
    animation: swirl-a 9s linear infinite;
    mix-blend-mode: screen;
  }
  @keyframes swirl-a {
    from { transform: rotate(0deg) scale(1.0); }
    to   { transform: rotate(360deg) scale(1.0); }
  }
  .alive .gas-a { animation-duration: 2.2s; }

  /* ═══════════════
     LAYER 3: GAS B — deep purple wisp, CCW
  ═══════════════ */
  .gas-b {
    background: conic-gradient(
      from 160deg at 42% 58%,
      transparent           0deg,
      rgba(160,40,255,0.10) 50deg,
      rgba(100,20,200,0.07) 110deg,
      transparent           170deg,
      rgba(255,200,80,0.12) 240deg,
      rgba(180,60,200,0.06) 300deg,
      transparent           360deg
    );
    animation: swirl-b 15s linear infinite reverse;
    mix-blend-mode: screen;
  }
  @keyframes swirl-b {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  .alive .gas-b { animation-duration: 4s; }

  /* ═══════════════
     LAYER 4: LATTICE — particle wire grid
  ═══════════════ */
  .lattice {
    background-image:
      linear-gradient(rgba(255,200,60,0.045) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,200,60,0.045) 1px, transparent 1px);
    background-size: 9px 9px;
    animation: lattice-drift 22s linear infinite;
    opacity: 1;
  }
  @keyframes lattice-drift {
    from { background-position: 0 0; }
    to   { background-position: 9px 9px; }
  }

  /* ═══════════════
     LAYER 5: PEARL — luminous translucent shell
  ═══════════════ */
  .pearl {
    background: radial-gradient(
      ellipse at 50% 50%,
      transparent          30%,
      rgba(255,225,150,0.04) 52%,
      rgba(255,245,210,0.09) 70%,
      rgba(255,255,255,0.20) 82%,
      rgba(240,235,255,0.14) 90%,
      transparent          100%
    );
    animation: pearl-breathe 5s ease-in-out infinite alternate;
  }
  @keyframes pearl-breathe {
    from { opacity: 0.65; }
    to   { opacity: 1.0;  }
  }

  /* ═══════════════
     LAYER 6: HOLO RIM — chromatic iridescent edge
  ═══════════════ */
  .holo {
    background: conic-gradient(
      #ff0055,
      #ff7700,
      #ffd700,
      #44ff88,
      #00d4ff,
      #aa44ff,
      #ff0055
    );
    /* mask: show only the outer rim band */
    -webkit-mask: radial-gradient(
      farthest-side,
      transparent 74%,
      rgba(0,0,0,0.5) 80%,
      rgba(0,0,0,0.85) 87%,
      black 93%,
      black 100%
    );
    mask: radial-gradient(
      farthest-side,
      transparent 74%,
      rgba(0,0,0,0.5) 80%,
      rgba(0,0,0,0.85) 87%,
      black 93%,
      black 100%
    );
    animation: holo-spin 5s linear infinite;
    opacity: 0.58;
  }
  @keyframes holo-spin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  .alive  .holo { opacity: 1; animation-duration: 1.2s; }
  .active .holo { opacity: 0.80; animation-duration: 3.5s; }

  /* ═══════════════
     LAYER 7: GLOSS — top-left specular reflection
  ═══════════════ */
  .gloss {
    background: radial-gradient(
      ellipse at 33% 24%,
      rgba(255,255,255,0.62) 0%,
      rgba(255,248,220,0.32) 28%,
      rgba(255,240,180,0.10) 52%,
      transparent            72%
    );
    filter: blur(1px);
    animation: gloss-pulse 6s ease-in-out infinite alternate;
  }
  @keyframes gloss-pulse {
    from { opacity: 0.7; }
    to   { opacity: 1.0; }
  }

  /* ═══════════════
     CORE STAR — breathing center point
  ═══════════════ */
  .core {
    position: absolute;
    width: 11px;
    height: 11px;
    top: 50%; left: 50%;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    pointer-events: none;
    background: radial-gradient(
      circle,
      rgba(255,255,240,0.98) 0%,
      rgba(255,225,100,0.75) 35%,
      rgba(255,185,0,0.35)   65%,
      transparent            100%
    );
    box-shadow:
      0 0 5px  rgba(255,245,200,0.9),
      0 0 12px rgba(255,210,50,0.6),
      0 0 24px rgba(255,165,0,0.28);
    animation: core-pulse 3.2s ease-in-out infinite;
  }
  @keyframes core-pulse {
    0%,100% { transform: translate(-50%,-50%) scale(1.0); opacity: 0.82; }
    50%     { transform: translate(-50%,-50%) scale(1.5); opacity: 1.0;  }
  }
  .alive .core {
    box-shadow:
      0 0 8px  rgba(255,245,200,1),
      0 0 22px rgba(255,210,50,0.9),
      0 0 44px rgba(255,165,0,0.5);
    animation-duration: 0.8s;
  }
</style>
