<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import OracleOrb from './OracleOrb.svelte';

  export let onNavigate: (screen: string) => void;

  let visible = false;

  onMount(() => {
    requestAnimationFrame(() => { visible = true; });
  });
</script>

<div class="floating-orb-wrap" class:visible on:click={() => onNavigate('malachi')} role="button" tabindex="0" aria-label="Open Malachi" on:keydown={e => e.key === 'Enter' && onNavigate('malachi')}>
  <div class="pill-backdrop"></div>
  <div class="orb-clip">
    <OracleOrb active={false} onClick={() => onNavigate('malachi')} />
  </div>
</div>

<style>
  .floating-orb-wrap {
    position: fixed;
    top: 14px;
    right: -4px;
    z-index: 900;
    display: flex;
    align-items: center;
    cursor: pointer;
    transform: scale(0);
    transform-origin: right center;
    transition: transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .floating-orb-wrap.visible {
    transform: scale(1);
  }

  .pill-backdrop {
    position: absolute;
    inset: -5px -4px -5px -6px;
    background: rgba(5, 5, 16, 0.75);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-radius: 50% 0 0 50%;
    border: 1px solid rgba(255, 215, 0, 0.15);
    border-right: none;
    z-index: 0;
  }

  .orb-clip {
    position: relative;
    z-index: 1;
    width: 38px;
    height: 38px;
    overflow: hidden;
    border-radius: 50%;
    pointer-events: none;
  }

  .orb-clip :global(.orb) {
    width: 38px !important;
    height: 38px !important;
    min-width: unset !important;
    min-height: unset !important;
  }
</style>
