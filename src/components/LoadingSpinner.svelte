<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  export let size: 'sm' | 'md' | 'lg' = 'md';
  export let color: string = 'var(--accent)';
  
  const sizes = {
    sm: '20px',
    md: '32px',
    lg: '48px'
  };
</script>

<div 
  class="spinner" 
  style="
    width: {sizes[size]};
    height: {sizes[size]};
    border-color: {color}33;
    border-top-color: {color};
  "
  data-testid="loading-spinner"
></div>

<style>
  .spinner {
    border: 3px solid;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  
  @keyframes spin {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }
</style>
