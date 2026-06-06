<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import { haptics } from '../utils/haptics';
  
  export let message: string;
  export let type: 'success' | 'error' | 'info' | 'warning' = 'info';
  export let duration: number = 3000;
  export let onClose: () => void;
  
  const icons = {
    success: '✓',
    error: '✕',
    info: 'ℹ',
    warning: '⚠'
  };
  
  const colors = {
    success: 'var(--success)',
    error: 'var(--danger)',
    info: 'var(--accent)',
    warning: 'var(--warning)'
  };
  
  let visible = true;
  
  $: {
    if (type === 'success') haptics.success();
    if (type === 'error') haptics.error();
    if (type === 'info' || type === 'warning') haptics.notification();
  }
  
  if (duration > 0) {
    setTimeout(() => {
      visible = false;
      setTimeout(onClose, 300);
    }, duration);
  }
  
  function handleClose() {
    haptics.light();
    visible = false;
    setTimeout(onClose, 300);
  }
</script>

{#if visible}
  <div
    class="toast {type}"
    style="--toast-color: {colors[type]}"
    in:fly={{ y: -20, duration: 300 }}
    out:fade={{ duration: 200 }}
    data-testid="toast-{type}"
  >
    <div class="toast-icon">{icons[type]}</div>
    <div class="toast-message">{message}</div>
    <button class="toast-close" on:click={handleClose} data-testid="toast-close">
      ×
    </button>
  </div>
{/if}

<style>
  .toast {
    position: absolute;
    top: 80px;
    left: 24px;
    right: 24px;
    padding: 16px;
    background: rgba(20, 20, 30, 0.95);
    backdrop-filter: blur(20px);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 16px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    gap: 12px;
    z-index: 10000;
  }
  
  .toast-icon {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--toast-color);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    font-weight: 700;
    flex-shrink: 0;
  }
  
  .toast-message {
    flex: 1;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    line-height: 1.4;
  }
  
  .toast-close {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.1);
    border: none;
    color: var(--text-secondary);
    font-size: 20px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    flex-shrink: 0;
  }
  
  .toast-close:hover {
    background: rgba(255, 255, 255, 0.2);
  }
  
  .toast.success {
    border-color: var(--success);
  }
  
  .toast.error {
    border-color: var(--danger);
  }
  
  .toast.warning {
    border-color: var(--warning);
  }
  
  .toast.info {
    border-color: var(--accent);
  }
</style>
