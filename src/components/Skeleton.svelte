<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  export let width: string = '100%';
  export let height: string = '20px';
  export let borderRadius: string = '8px';
  export let variant: 'text' | 'rectangular' | 'circular' = 'rectangular';
</script>

<div 
  class="skeleton {variant}"
  style="
    width: {width};
    height: {height};
    border-radius: {variant === 'circular' ? '50%' : borderRadius};
  "
  data-testid="skeleton"
></div>

<style>
  .skeleton {
    background: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0.05) 0%,
      rgba(255, 255, 255, 0.1) 50%,
      rgba(255, 255, 255, 0.05) 100%
    );
    background-size: 200% 100%;
    animation: shimmer 1.5s ease-in-out infinite;
    display: inline-block;
  }
  
  .skeleton.text {
    height: 1em;
    border-radius: 4px;
  }
  
  .skeleton.circular {
    border-radius: 50%;
  }
  
  @keyframes shimmer {
    0% {
      background-position: -200% 0;
    }
    100% {
      background-position: 200% 0;
    }
  }
</style>
