<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  
  let hasError = false;
  let errorMessage = '';
  
  function handleError(event: ErrorEvent) {
    hasError = true;
    errorMessage = event.message || 'An unexpected error occurred';
    console.error('Error caught by boundary:', event.error);
  }
  
  function handleReset() {
    hasError = false;
    errorMessage = '';
    window.location.reload();
  }
  
  onMount(() => {
    window.addEventListener('error', handleError);
    return () => {
      window.removeEventListener('error', handleError);
    };
  });
</script>

{#if hasError}
  <div class="error-boundary" data-testid="error-boundary">
    <Card glass={true} padding="xl">
      <div class="error-content">
        <div class="error-icon">⚠️</div>
        <h2 class="error-title">Something went wrong</h2>
        <p class="error-message">{errorMessage}</p>
        <Button on:click={handleReset} data-testid="button-reset">
          Reload App
        </Button>
      </div>
    </Card>
  </div>
{:else}
  <slot />
{/if}

<style>
  .error-boundary {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: var(--bg-primary);
  }
  
  .error-content {
    text-align: center;
    max-width: 400px;
  }
  
  .error-icon {
    font-size: 64px;
    margin-bottom: 16px;
  }
  
  .error-title {
    font-size: 24px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 12px 0;
  }
  
  .error-message {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0 0 24px 0;
    line-height: 1.6;
  }
</style>
