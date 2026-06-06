<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { haptics } from '../utils/haptics';

  export let variant: 'primary' | 'secondary' | 'ghost' | 'danger' = 'primary';
  export let size: 'sm' | 'md' | 'lg' = 'md';
  export let disabled = false;
  export let fullWidth = false;
  export let icon: any = null;
  export let pulse = false;
  
  function handleClick(e: MouseEvent) {
    if (!disabled) {
      haptics.medium();
    }
  }

  const sizeClasses = {
    sm: 'tile-sm',
    md: 'tile-md',
    lg: 'tile-lg'
  };
  
  const iconSizes = {
    sm: 20,
    md: 24,
    lg: 28
  };
</script>

<button
  class="premium-tile premium-tile-{variant} {sizeClasses[size]} {fullWidth ? 'w-full' : ''} {pulse ? 'pulse' : ''}"
  {disabled}
  on:click={handleClick}
  on:click
  data-testid="button-{variant}"
>
  <div class="honeycomb-pattern"></div>
  
  <div class="tile-content">
    {#if icon}
      <div class="tile-icon">
        <svelte:component this={icon} size={iconSizes[size]} strokeWidth={2.5} />
      </div>
    {/if}
    <div class="tile-label"><slot /></div>
  </div>
  
  <div class="shimmer-overlay"></div>
</button>

<style>
  :global(.premium-tile) {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    border-radius: 20px !important;
    cursor: pointer;
    border: none !important;
    outline: none !important;
    display: inline-flex !important;
    flex-direction: column !important;
    align-items: center !important;
    justify-content: center !important;
    position: relative;
    overflow: hidden;
    isolation: isolate;
    transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94) !important;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    -webkit-user-select: none;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  :global(.premium-tile.tile-sm) {
    min-width: 47px;
    min-height: 47px;
    padding: 10px 8px;
  }
  
  :global(.premium-tile.tile-md) {
    min-width: 56px;
    min-height: 56px;
    padding: 12px 10px;
  }
  
  :global(.premium-tile.tile-lg) {
    min-width: 68px;
    min-height: 68px;
    padding: 16px 12px;
  }

  .honeycomb-pattern {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background-image: 
      radial-gradient(circle at 0% 0%, rgba(255, 215, 0, 0.05) 1px, transparent 1px),
      radial-gradient(circle at 50% 0%, rgba(255, 215, 0, 0.05) 1px, transparent 1px),
      radial-gradient(circle at 25% 43.3%, rgba(255, 215, 0, 0.05) 1px, transparent 1px),
      radial-gradient(circle at 75% 43.3%, rgba(255, 215, 0, 0.05) 1px, transparent 1px);
    background-size: 40px 69.28px;
    background-position: 0 0, 20px 0, 0 34.64px, 20px 34.64px;
    opacity: 0.5;
    pointer-events: none;
    z-index: 1;
  }

  .tile-content {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
  }

  .tile-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    filter: drop-shadow(0 0 8px currentColor) drop-shadow(0 0 4px currentColor);
    transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  }
  
  .tile-label {
    font-weight: 700;
    letter-spacing: 1px;
    text-transform: uppercase;
    font-size: 11px;
    text-align: center;
    line-height: 1.2;
    transition: all 0.3s ease;
  }

  .shimmer-overlay {
    position: absolute;
    top: -50%;
    left: -50%;
    width: 200%;
    height: 200%;
    background: linear-gradient(
      45deg,
      transparent 35%,
      rgba(255, 255, 255, 0.08) 50%,
      transparent 65%
    );
    animation: tile-shimmer 5s ease-in-out infinite;
    pointer-events: none;
    z-index: 3;
  }

  @keyframes tile-shimmer {
    0%, 100% { transform: translateX(-100%) translateY(-100%) rotate(45deg); }
    50% { transform: translateX(100%) translateY(100%) rotate(45deg); }
  }

  :global(.premium-tile-primary) {
    background: 
      linear-gradient(145deg, rgba(0, 212, 255, 0.12) 0%, rgba(0, 180, 230, 0.06) 50%, rgba(0, 140, 200, 0.03) 100%),
      radial-gradient(circle at 30% 20%, rgba(0, 212, 255, 0.08) 0%, transparent 60%),
      rgba(12, 14, 24, 0.85) !important;
    border: 1.5px solid rgba(0, 212, 255, 0.35) !important;
    color: rgba(255, 255, 255, 0.95) !important;
    backdrop-filter: blur(24px) saturate(1.4);
    -webkit-backdrop-filter: blur(24px) saturate(1.4);
    
    box-shadow: 
      0 1px 1px rgba(0, 212, 255, 0.15) inset,
      0 -1px 1px rgba(0, 0, 0, 0.2) inset,
      0 8px 24px rgba(0, 0, 0, 0.4),
      0 4px 12px rgba(0, 212, 255, 0.12),
      0 2px 6px rgba(0, 0, 0, 0.3) !important;
  }

  :global(.premium-tile-primary .shimmer-overlay) {
    background: linear-gradient(
      45deg,
      transparent 35%,
      rgba(0, 212, 255, 0.1) 50%,
      transparent 65%
    );
  }

  :global(.premium-tile-primary:hover:not(:disabled)) {
    transform: translateY(-3px) scale(1.02) !important;
    border-color: rgba(0, 224, 255, 0.55) !important;
    background: 
      linear-gradient(145deg, rgba(0, 224, 255, 0.18) 0%, rgba(0, 192, 240, 0.10) 50%, rgba(0, 160, 215, 0.06) 100%),
      radial-gradient(circle at 30% 20%, rgba(0, 224, 255, 0.12) 0%, transparent 60%),
      rgba(12, 14, 24, 0.90) !important;
    
    box-shadow: 
      0 1px 2px rgba(0, 224, 255, 0.2) inset,
      0 -1px 2px rgba(0, 0, 0, 0.2) inset,
      0 12px 32px rgba(0, 0, 0, 0.45),
      0 6px 18px rgba(0, 212, 255, 0.2),
      0 3px 8px rgba(0, 0, 0, 0.35) !important;
  }

  :global(.premium-tile-primary:hover:not(:disabled) .tile-icon) {
    transform: scale(1.08) translateY(-1px);
    filter: drop-shadow(0 0 12px currentColor) drop-shadow(0 0 6px currentColor);
  }

  :global(.premium-tile-primary:active:not(:disabled)) {
    transform: translateY(-1px) scale(0.98) !important;
    box-shadow: 
      0 1px 1px rgba(0, 212, 255, 0.1) inset,
      inset 0 3px 8px rgba(0, 0, 0, 0.3),
      0 4px 16px rgba(0, 0, 0, 0.4) !important;
  }

  :global(.premium-tile-secondary) {
    background: 
      linear-gradient(145deg, rgba(255, 215, 0, 0.12) 0%, rgba(255, 180, 0, 0.06) 50%, rgba(255, 140, 0, 0.03) 100%),
      radial-gradient(circle at 30% 20%, rgba(255, 215, 0, 0.08) 0%, transparent 60%),
      rgba(12, 14, 24, 0.85) !important;
    border: 1.5px solid rgba(255, 215, 0, 0.35) !important;
    color: #FFD700 !important;
    backdrop-filter: blur(24px) saturate(1.4);
    -webkit-backdrop-filter: blur(24px) saturate(1.4);
    
    box-shadow: 
      0 1px 1px rgba(255, 215, 0, 0.15) inset,
      0 -1px 1px rgba(0, 0, 0, 0.2) inset,
      0 8px 24px rgba(0, 0, 0, 0.4),
      0 4px 12px rgba(255, 215, 0, 0.10),
      0 2px 6px rgba(0, 0, 0, 0.3) !important;
  }

  :global(.premium-tile-secondary .shimmer-overlay) {
    background: linear-gradient(
      45deg,
      transparent 35%,
      rgba(255, 215, 0, 0.1) 50%,
      transparent 65%
    );
    animation: tile-shimmer 6s ease-in-out infinite;
  }

  :global(.premium-tile-secondary:hover:not(:disabled)) {
    transform: translateY(-3px) scale(1.02) !important;
    border-color: rgba(255, 223, 0, 0.55) !important;
    background: 
      linear-gradient(145deg, rgba(255, 223, 0, 0.18) 0%, rgba(255, 192, 0, 0.10) 50%, rgba(255, 160, 0, 0.06) 100%),
      radial-gradient(circle at 30% 20%, rgba(255, 223, 0, 0.12) 0%, transparent 60%),
      rgba(12, 14, 24, 0.90) !important;
    color: #FFE44D !important;
    
    box-shadow: 
      0 1px 2px rgba(255, 223, 0, 0.2) inset,
      0 -1px 2px rgba(0, 0, 0, 0.2) inset,
      0 12px 32px rgba(0, 0, 0, 0.45),
      0 6px 18px rgba(255, 215, 0, 0.18),
      0 3px 8px rgba(0, 0, 0, 0.35) !important;
  }

  :global(.premium-tile-secondary:hover:not(:disabled) .tile-icon) {
    transform: scale(1.08) translateY(-1px);
    filter: drop-shadow(0 0 12px currentColor) drop-shadow(0 0 6px currentColor);
  }

  :global(.premium-tile-secondary:active:not(:disabled)) {
    transform: translateY(-1px) scale(0.98) !important;
    box-shadow: 
      0 1px 1px rgba(255, 215, 0, 0.1) inset,
      inset 0 3px 8px rgba(0, 0, 0, 0.3),
      0 4px 16px rgba(0, 0, 0, 0.4) !important;
  }

  :global(.premium-tile-ghost) {
    background: 
      linear-gradient(145deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%),
      radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.06) 0%, transparent 60%),
      rgba(12, 14, 24, 0.75) !important;
    border: 1.5px solid rgba(255, 255, 255, 0.18) !important;
    color: rgba(255, 255, 255, 0.95) !important;
    backdrop-filter: blur(20px) saturate(1.3);
    -webkit-backdrop-filter: blur(20px) saturate(1.3);
    
    box-shadow: 
      0 1px 1px rgba(255, 255, 255, 0.1) inset,
      0 -1px 1px rgba(0, 0, 0, 0.2) inset,
      0 6px 20px rgba(0, 0, 0, 0.35),
      0 3px 10px rgba(0, 0, 0, 0.25) !important;
  }

  :global(.premium-tile-ghost .shimmer-overlay) {
    background: linear-gradient(
      45deg,
      transparent 40%,
      rgba(255, 255, 255, 0.06) 50%,
      transparent 60%
    );
    animation: tile-shimmer 7s ease-in-out infinite;
  }

  :global(.premium-tile-ghost:hover:not(:disabled)) {
    transform: translateY(-3px) scale(1.02) !important;
    border-color: rgba(255, 255, 255, 0.3) !important;
    background: 
      linear-gradient(145deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.05) 100%),
      radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
      rgba(12, 14, 24, 0.82) !important;
    color: #FFFFFF !important;
    
    box-shadow: 
      0 1px 2px rgba(255, 255, 255, 0.15) inset,
      0 -1px 2px rgba(0, 0, 0, 0.2) inset,
      0 10px 28px rgba(0, 0, 0, 0.4),
      0 5px 14px rgba(255, 255, 255, 0.08),
      0 2px 7px rgba(0, 0, 0, 0.3) !important;
  }

  :global(.premium-tile-ghost:hover:not(:disabled) .tile-icon) {
    transform: scale(1.08) translateY(-1px);
    filter: drop-shadow(0 0 12px currentColor) drop-shadow(0 0 6px currentColor);
  }

  :global(.premium-tile-ghost:active:not(:disabled)) {
    transform: translateY(-1px) scale(0.98) !important;
    box-shadow: 
      0 1px 1px rgba(255, 255, 255, 0.08) inset,
      inset 0 3px 8px rgba(0, 0, 0, 0.3),
      0 4px 16px rgba(0, 0, 0, 0.35) !important;
  }

  :global(.premium-tile-danger) {
    background: 
      linear-gradient(145deg, rgba(255, 51, 102, 0.15) 0%, rgba(255, 26, 77, 0.08) 100%),
      radial-gradient(circle at 30% 20%, rgba(255, 51, 102, 0.10) 0%, transparent 60%),
      rgba(12, 14, 24, 0.85) !important;
    border: 1.5px solid rgba(255, 51, 102, 0.4) !important;
    color: rgba(255, 255, 255, 0.95) !important;
    backdrop-filter: blur(24px) saturate(1.4);
    -webkit-backdrop-filter: blur(24px) saturate(1.4);
    
    box-shadow: 
      0 1px 1px rgba(255, 51, 102, 0.15) inset,
      0 -1px 1px rgba(0, 0, 0, 0.2) inset,
      0 8px 24px rgba(0, 0, 0, 0.4),
      0 4px 12px rgba(255, 51, 102, 0.12),
      0 2px 6px rgba(0, 0, 0, 0.3) !important;
  }

  :global(.premium-tile-danger:hover:not(:disabled)) {
    transform: translateY(-3px) scale(1.02) !important;
    border-color: rgba(255, 68, 119, 0.6) !important;
    background: 
      linear-gradient(145deg, rgba(255, 68, 119, 0.22) 0%, rgba(255, 43, 94, 0.12) 100%),
      radial-gradient(circle at 30% 20%, rgba(255, 68, 119, 0.14) 0%, transparent 60%),
      rgba(12, 14, 24, 0.90) !important;
    
    box-shadow: 
      0 1px 2px rgba(255, 68, 119, 0.2) inset,
      0 -1px 2px rgba(0, 0, 0, 0.2) inset,
      0 12px 32px rgba(0, 0, 0, 0.45),
      0 6px 18px rgba(255, 51, 102, 0.2),
      0 3px 8px rgba(0, 0, 0, 0.35) !important;
  }

  :global(.premium-tile-danger:hover:not(:disabled) .tile-icon) {
    transform: scale(1.08) translateY(-1px);
    filter: drop-shadow(0 0 12px currentColor) drop-shadow(0 0 6px currentColor);
  }

  :global(.premium-tile-danger:active:not(:disabled)) {
    transform: translateY(-1px) scale(0.98) !important;
    box-shadow: 
      0 1px 1px rgba(255, 51, 102, 0.1) inset,
      inset 0 3px 8px rgba(0, 0, 0, 0.3),
      0 4px 16px rgba(0, 0, 0, 0.4) !important;
  }

  :global(.premium-tile.pulse) {
    animation: tile-glow-pulse 3s ease-in-out infinite !important;
  }

  @keyframes tile-glow-pulse {
    0%, 100% {
      transform: scale(1);
      filter: brightness(1);
    }
    50% {
      transform: scale(1);
      filter: brightness(1.08);
    }
  }

  :global(.premium-tile:disabled) {
    opacity: 0.35 !important;
    cursor: not-allowed !important;
    transform: none !important;
    filter: saturate(0.4) grayscale(0.5) !important;
    box-shadow: 0 3px 12px rgba(0, 0, 0, 0.15) !important;
  }

  :global(.premium-tile:disabled .tile-icon),
  :global(.premium-tile:disabled .shimmer-overlay) {
    opacity: 0.5;
  }

  @media (hover: none) {
    :global(.premium-tile:active:not(:disabled)) {
      transform: scale(0.97) !important;
    }
  }

  :global(.premium-tile.w-full) {
    width: 100% !important;
    min-width: auto !important;
  }
</style>
