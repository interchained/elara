<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  
  export let url: string;
  export let title: string = 'Web View';
  export let height: string = '600px';
  export let allowFullscreen: boolean = true;
  
  let iframe: HTMLIFrameElement;
  let loading = true;
  let error = false;

  onMount(() => {
    if (iframe) {
      iframe.onload = () => {
        loading = false;
        error = false;
      };
      
      iframe.onerror = () => {
        loading = false;
        error = true;
      };
    }
  });

  function reload() {
    loading = true;
    error = false;
    if (iframe) {
      iframe.src = iframe.src;
    }
  }
</script>

<div class="webview-container" data-testid="component-webview">
  <div class="webview-header">
    <div class="webview-title">{title}</div>
    <button class="reload-btn" on:click={reload} data-testid="button-reload-webview">
      🔄
    </button>
  </div>

  {#if loading}
    <div class="loading-state" style="height: {height}">
      <div class="spinner"></div>
      <div class="loading-text">Loading...</div>
    </div>
  {/if}

  {#if error}
    <div class="error-state" style="height: {height}">
      <div class="error-icon">⚠️</div>
      <div class="error-text">Failed to load content</div>
      <button class="retry-btn" on:click={reload}>Retry</button>
    </div>
  {:else}
    <iframe
      bind:this={iframe}
      src={url}
      title={title}
      class="webview-frame"
      class:hidden={loading}
      style="height: {height}"
      allowfullscreen={allowFullscreen}
      sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals"
      data-testid="iframe-webview"
    />
  {/if}
</div>

<style>
  .webview-container {
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    overflow: hidden;
    backdrop-filter: blur(20px);
  }

  .webview-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: rgba(0, 0, 0, 0.3);
    border-bottom: 1px solid rgba(255, 215, 0, 0.1);
  }

  .webview-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .reload-btn {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: rgba(255, 215, 0, 0.1);
    border: 1px solid rgba(255, 215, 0, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s ease;
    font-size: 16px;
  }

  .reload-btn:hover {
    background: rgba(255, 215, 0, 0.2);
    border-color: rgba(255, 215, 0, 0.4);
    transform: rotate(180deg);
  }

  .webview-frame {
    width: 100%;
    border: none;
    display: block;
    background: white;
  }

  .webview-frame.hidden {
    display: none;
  }

  .loading-state,
  .error-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
  }

  .spinner {
    width: 48px;
    height: 48px;
    border: 4px solid rgba(255, 215, 0, 0.2);
    border-top-color: #FFD700;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .loading-text {
    font-size: 14px;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .error-state {
    background: rgba(255, 68, 68, 0.05);
  }

  .error-icon {
    font-size: 48px;
  }

  .error-text {
    font-size: 16px;
    color: var(--danger);
    font-weight: 600;
  }

  .retry-btn {
    padding: 10px 24px;
    background: rgba(255, 215, 0, 0.15);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 12px;
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .retry-btn:hover {
    background: rgba(255, 215, 0, 0.25);
    border-color: rgba(255, 215, 0, 0.5);
    transform: translateY(-2px);
  }
</style>
