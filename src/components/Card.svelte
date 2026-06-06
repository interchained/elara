<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  export let glass = true;
  export let padding: 'sm' | 'md' | 'lg' = 'md';
  export let clickable = false;

  const paddingClasses = {
    sm: 'p-3',
    md: 'p-4',
    lg: 'p-6'
  };
</script>

<div
  class="card {paddingClasses[padding]} {glass ? 'glass' : 'elevated'} {clickable ? 'clickable' : ''}"
  on:click
  {...$$restProps}
  data-testid="card"
>
  <slot />
</div>

<style>
  .card {
    border-radius: 16px;
    transition: all 0.2s ease;
    position: relative;
    z-index: 1;
    overflow: hidden;
  }

  .glass {
    background: rgba(255, 255, 255, 0.05);
    backdrop-filter: blur(20px);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .elevated {
    background: var(--bg-elevated);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  }

  .clickable {
    cursor: pointer;
  }

  .clickable:hover {
    transform: translateY(-2px);
    border-color: rgba(255, 255, 255, 0.2);
  }

  .clickable:active {
    transform: translateY(0);
  }

  :global(.android-skin) .glass {
    background: rgba(12, 12, 16, 0.95) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1px solid rgba(255, 255, 255, 0.06) !important;
    box-shadow:
      0 4px 12px rgba(0, 0, 0, 0.3),
      0 0 20px rgba(212, 168, 67, 0.08) !important;
    transition: border-color 0.2s cubic-bezier(0.4, 0, 0.2, 1),
                box-shadow 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
  }

  :global(.android-skin) .glass::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(90deg,
      transparent 0%,
      rgba(255, 215, 0, 0.2) 30%,
      rgba(255, 215, 0, 0.35) 50%,
      rgba(255, 215, 0, 0.2) 70%,
      transparent 100%);
    z-index: 1;
    pointer-events: none;
  }

  :global(.android-skin) .clickable.glass:active {
    border-color: rgba(255, 215, 0, 0.15) !important;
    box-shadow:
      0 8px 30px rgba(0, 0, 0, 0.35),
      0 2px 8px rgba(0, 0, 0, 0.2),
      0 0 30px rgba(212, 168, 67, 0.12) !important;
    transform: translateY(0);
  }

  :global(.android-skin) .elevated {
    background: rgba(12, 12, 16, 0.95) !important;
    border: 1px solid rgba(255, 255, 255, 0.06) !important;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
</style>
