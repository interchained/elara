<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  
  export let onCreateWallet: () => void;
  export let onImportWallet: () => void;
  
  let logoVisible = false;
  let contentVisible = false;
  
  onMount(() => {
    // Smooth entrance animations
    setTimeout(() => logoVisible = true, 100);
    setTimeout(() => contentVisible = true, 400);
  });
</script>

<div class="welcome-screen">
  <!-- Logo Section -->
  <div class="logo-section" class:visible={logoVisible}>
    <div class="logo">
      <img src="/assets/elara-logo-v2.png" alt="Elara Wallet" class="logo-image" />
    </div>
    <h1 class="title">Elara Wallet</h1>
    <p class="tagline">Your secure gateway to Interchained</p>
  </div>
  
  <!-- Action Buttons -->
  <div class="actions" class:visible={contentVisible}>
    <button class="btn-primary" on:click={onCreateWallet} data-testid="button-create-wallet">
      <span class="btn-text">Create New Wallet</span>
    </button>
    
    <button class="btn-secondary" on:click={onImportWallet} data-testid="button-import-wallet">
      <span class="btn-text">Import Existing Wallet</span>
    </button>
    
    <a href="#learn-more" class="learn-more">Learn More</a>
  </div>
</div>

<style>
  .welcome-screen {
    min-height: 100%;
    background: #0A0E1A;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 60px 24px 40px;
  }
  
  /* Logo Section */
  .logo-section {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transform: translateY(20px);
    transition: all 0.6s cubic-bezier(0.4, 0, 0.2, 1);
  }
  
  .logo-section.visible {
    opacity: 1;
    transform: translateY(0);
  }
  
  .logo {
    position: relative;
    margin-bottom: 24px;
  }
  
  .logo-image {
    width: 200px;
    height: auto;
    filter: drop-shadow(0 0 40px rgba(255, 215, 0, 0.4));
    animation: pulse 3s ease-in-out infinite;
  }
  
  @keyframes pulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.05); }
  }
  
  @keyframes glow {
    0%, 100% { opacity: 0.3; }
    50% { opacity: 0.5; }
  }
  
  .title {
    font-size: 40px;
    font-weight: 700;
    color: #FFFFFF;
    margin-bottom: 8px;
    letter-spacing: -0.5px;
  }
  
  .tagline {
    font-size: 16px;
    color: #8E95A5;
    text-align: center;
    line-height: 1.5;
  }
  
  /* Action Buttons */
  .actions {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    opacity: 0;
    transform: translateY(20px);
    transition: all 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.2s;
  }
  
  .actions.visible {
    opacity: 1;
    transform: translateY(0);
  }
  
  /* Primary Button */
  .btn-primary {
    background: linear-gradient(135deg, #00F0FF 0%, #0080FF 50%, #6B3AFF 100%);
    border: none;
    border-radius: 16px;
    padding: 18px 32px;
    font-size: 16px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
    transition: all 0.3s ease;
    box-shadow: 0 8px 24px rgba(0, 128, 255, 0.3);
  }
  
  .btn-primary:hover {
    transform: translateY(-2px);
    box-shadow: 0 12px 32px rgba(0, 128, 255, 0.4);
  }
  
  .btn-primary:active {
    transform: translateY(0);
  }
  
  /* Secondary Button */
  .btn-secondary {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(20px);
    border-radius: 16px;
    padding: 18px 32px;
    font-size: 16px;
    font-weight: 600;
    color: #FFFFFF;
    cursor: pointer;
    transition: all 0.3s ease;
  }
  
  .btn-secondary:hover {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.2);
    transform: translateY(-2px);
  }
  
  .btn-secondary:active {
    transform: translateY(0);
  }
  
  .btn-text {
    display: block;
  }
  
  /* Learn More Link */
  .learn-more {
    text-align: center;
    color: #8E95A5;
    font-size: 14px;
    text-decoration: none;
    padding: 12px;
    transition: color 0.3s ease;
  }
  
  .learn-more:hover {
    color: #00F0FF;
  }
</style>
