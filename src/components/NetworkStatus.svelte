<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  
  let isOnline = true;
  let blockHeight = 812543;
  let lastUpdate = Date.now();
  let interval: any;
  
  onMount(() => {
    isOnline = navigator.onLine;
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    interval = setInterval(() => {
      if (isOnline) {
        blockHeight += Math.floor(Math.random() * 2);
        lastUpdate = Date.now();
      }
    }, 10000);
  });
  
  onDestroy(() => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    if (interval) clearInterval(interval);
  });
  
  function handleOnline() {
    isOnline = true;
  }
  
  function handleOffline() {
    isOnline = false;
  }
  
  function getTimeSince(): string {
    const seconds = Math.floor((Date.now() - lastUpdate) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  }
</script>

<div class="network-status" data-testid="network-status">
  <div class="status-indicator {isOnline ? 'online' : 'offline'}">
    <span class="dot"></span>
    <span class="status-text">{isOnline ? 'Online' : 'Offline'}</span>
  </div>
  {#if isOnline}
    <div class="block-info">
      <span class="block-label">Block:</span>
      <span class="block-number" data-testid="block-height">{blockHeight.toLocaleString()}</span>
    </div>
    <div class="sync-time" data-testid="sync-time">{getTimeSince()}</div>
  {/if}
</div>

<style>
  .network-status {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    font-size: 12px;
  }
  
  .status-indicator {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--text-tertiary);
  }
  
  .status-indicator.online .dot {
    background: var(--success);
    animation: pulse-dot 2s ease-in-out infinite;
  }
  
  .status-indicator.offline .dot {
    background: var(--danger);
  }
  
  @keyframes pulse-dot {
    0%, 100% {
      opacity: 1;
      box-shadow: 0 0 0 0 rgba(0, 255, 148, 0.7);
    }
    50% {
      opacity: 0.8;
      box-shadow: 0 0 0 4px rgba(0, 255, 148, 0);
    }
  }
  
  .status-text {
    font-weight: 600;
    color: var(--text-primary);
  }
  
  .block-info {
    display: flex;
    gap: 4px;
    padding-left: 12px;
    border-left: 1px solid rgba(255, 255, 255, 0.1);
  }
  
  .block-label {
    color: var(--text-secondary);
  }
  
  .block-number {
    color: var(--accent);
    font-weight: 600;
    font-family: var(--font-mono);
  }
  
  .sync-time {
    color: var(--text-tertiary);
    margin-left: auto;
  }
</style>
