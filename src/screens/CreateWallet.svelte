<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import Button from '../components/Button.svelte';
  import Card from '../components/Card.svelte';
  import { CryptoService, type MultiCoinWallet } from '../services/crypto';
  import { WalletStorageService } from '../utils/walletStorage';
  import { toastStore } from '../stores/toastStore';
  import { ShieldCheck } from 'lucide-svelte';

  export let onComplete: () => void;
  export let pin: string;

  let step = 1;
  let generating = true;
  let wallet: MultiCoinWallet | null = null;
  let saving = false;
  let walletLabel = '';
  let particles: Array<{ x: number; y: number; delay: number; duration: number }> = [];

  onMount(() => {
    for (let i = 0; i < 30; i++) {
      particles.push({
        x: Math.random() * 100,
        y: Math.random() * 100,
        delay: Math.random() * 5,
        duration: 8 + Math.random() * 4
      });
    }
    particles = particles;

    setTimeout(async () => {
      try {
        wallet = CryptoService.generateMultiCoinWallet();
        generating = false;
        step = 2;
      } catch (error) {
        toastStore.error('Failed to generate wallet');
        generating = false;
      }
    }, 2000);
  });

  async function proceedToSetupWallet() {
    if (!walletLabel.trim()) {
      toastStore.warning('Please enter a wallet name');
      return;
    }
    if (!wallet) return;
    saving = true;

    try {
      await WalletStorageService.addWallet(
        wallet.btc.mnemonic,
        pin,
        walletLabel,
        wallet.btc.address,
        wallet.itc.address,
        'mainnet',
        undefined,
        undefined,
        undefined,
        undefined,
        wallet.btc.wif,
        wallet.itc.wif,
        'lightning'
      );
      
      toastStore.success('Wallet created! BTC + ITC ready');
      step = 3;
    } catch (error) {
      toastStore.error('Failed to save wallet');
    }
    saving = false;
  }
</script>

<div class="create-wallet" data-testid="screen-create-wallet">
  <!-- Honeycomb Background -->
  <svg class="honeycomb-bg" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="goldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#FFD700;stop-opacity:0.1" />
        <stop offset="50%" style="stop-color:#FFA500;stop-opacity:0.15" />
        <stop offset="100%" style="stop-color:#CD7F32;stop-opacity:0.1" />
      </linearGradient>
      
      <pattern id="honeycomb" x="0" y="0" width="60" height="104" patternUnits="userSpaceOnUse">
        <polygon points="30,0 60,17 60,52 30,69 0,52 0,17" 
                 fill="none" 
                 stroke="url(#goldGradient)" 
                 stroke-width="0.5" 
                 opacity="0.3"/>
        <polygon points="30,0 60,17 60,52 30,69 0,52 0,17" 
                 fill="none" 
                 stroke="#FFD700" 
                 stroke-width="0.5" 
                 opacity="0.1"
                 class="hex-glow"/>
      </pattern>
      
      <filter id="glow">
        <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
        <feMerge>
          <feMergeNode in="coloredBlur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </defs>
    
    <rect width="400" height="800" fill="url(#honeycomb)" />
    
    <!-- Floating golden hexagon particles -->
    {#each particles as particle}
      <polygon 
        points="15,0 30,8.5 30,25.5 15,34 0,25.5 0,8.5"
        fill="#FFD700"
        opacity="0.05"
        filter="url(#glow)"
        class="hex-particle"
        style="
          transform: translate({particle.x}%, {particle.y}%);
          animation: float {particle.duration}s ease-in-out infinite {particle.delay}s;
        "
      />
    {/each}
  </svg>

  <!-- Golden Particles Overlay -->
  <div class="particles-overlay">
    {#each Array(20) as _, i}
      <div class="particle" style="
        left: {Math.random() * 100}%;
        top: {Math.random() * 100}%;
        animation-delay: {Math.random() * 5}s;
        animation-duration: {3 + Math.random() * 2}s;
      "></div>
    {/each}
  </div>

  <div class="content-wrapper">
    {#if step === 1}
      <!-- Step 1: Generating -->
      <div class="step-container">
        <div class="logo-hexagon">
          <div class="hex-spinner">
            <svg viewBox="0 0 100 100">
              <polygon points="50,5 90,27.5 90,72.5 50,95 10,72.5 10,27.5" 
                       fill="none" 
                       stroke="url(#goldGradient)" 
                       stroke-width="2"
                       filter="url(#glow)"/>
              <polygon points="50,15 80,32.5 80,67.5 50,85 20,67.5 20,32.5" 
                       fill="rgba(255, 215, 0, 0.1)" 
                       stroke="#FFD700" 
                       stroke-width="1"/>
            </svg>
          </div>
          <img src="/assets/elara-logo.png" alt="Elara" class="hex-logo-img" />
        </div>

        <h1 class="title">Forging Your Vault</h1>
        <p class="subtitle">Crystallizing quantum-secured keys</p>
        <div class="tech-badge">BIP39 • BIP84 • SECP256k1</div>
        
        <div class="progress-hexagons">
          <div class="hex hex-active"></div>
          <div class="hex hex-pulse"></div>
          <div class="hex"></div>
        </div>
      </div>

    {:else if step === 2}
      <!-- Step 2: Wallet Setup -->
      <div class="step-container">
        <div class="logo-hexagon">
          <img src="/assets/elara-logo.png" alt="Elara" class="hex-logo-img-static" />
        </div>

        <h1 class="title gold-text">Name Your Wallet</h1>
        <p class="subtitle">One seed. Two chains. BTC + ITC.</p>

        <div class="input-container">
          <input
            type="text"
            class="wallet-name-input"
            placeholder="My Crypto Wallet"
            bind:value={walletLabel}
            maxlength="30"
            data-testid="input-wallet-label"
          />
        </div>

        <div class="multi-coin-preview">
          <div class="coin-preview">
            <div class="coin-icon-preview">₿</div>
            <div class="coin-info">
              <div class="coin-name">Bitcoin</div>
              <div class="coin-address">
                {#if wallet}
                  {wallet.btc.address.slice(0, 10)}...{wallet.btc.address.slice(-8)}
                {/if}
              </div>
            </div>
          </div>
          <div class="coin-preview">
            <div class="coin-icon-preview">⛓️</div>
            <div class="coin-info">
              <div class="coin-name">Interchained</div>
              <div class="coin-address">
                {#if wallet}
                  {wallet.itc.address.slice(0, 10)}...{wallet.itc.address.slice(-8)}
                {/if}
              </div>
            </div>
          </div>
        </div>

        <button 
          class="golden-btn"
          disabled={!walletLabel.trim() || saving}
          on:click={proceedToSetupWallet}
          data-testid="button-proceed-wallet-setup"
        >
          <span class="btn-shine"></span>
          {saving ? 'Creating...' : 'Create Wallet →'}
        </button>
      </div>

    {:else}
      <!-- Step 3: Success -->
      <div class="step-container">
        <div class="success-hex">
          <svg viewBox="0 0 120 120" class="success-burst">
            <polygon points="60,5 105,32.5 105,87.5 60,115 15,87.5 15,32.5" 
                     fill="rgba(255, 215, 0, 0.2)" 
                     stroke="#FFD700" 
                     stroke-width="3"
                     filter="url(#glow)"/>
            <polygon points="60,15 95,37.5 95,82.5 60,105 25,82.5 25,37.5" 
                     fill="rgba(255, 215, 0, 0.1)" 
                     stroke="#FFA500" 
                     stroke-width="2"/>
          </svg>
          <div class="success-icon">✓</div>
          <div class="success-rays"></div>
        </div>

        <h1 class="title gold-text">Vault Activated!</h1>
        <p class="subtitle">Your dual-chain fortress is ready</p>

        <div class="wallet-cards">
          <div class="wallet-card btc-card">
            <div class="card-hex"></div>
            <div class="coin-icon">₿</div>
            <div class="coin-label">Bitcoin</div>
            <div class="address-text" data-testid="text-btc-address">
              {wallet?.btc.address.substring(0, 22)}...
            </div>
          </div>
          
          <div class="wallet-card itc-card">
            <div class="card-hex"></div>
            <div class="coin-icon">⚡</div>
            <div class="coin-label">Interchained</div>
            <div class="address-text" data-testid="text-itc-address">
              {wallet?.itc.address.substring(0, 22)}...
            </div>
          </div>
        </div>

        <div class="security-seal">
          <div class="seal-hex"></div>
          <span class="seal-icon">🔐</span>
          <span class="seal-text">Vault Secured</span>
        </div>

        <button class="golden-btn primary" on:click={onComplete} data-testid="button-go-to-dashboard">
          <span class="btn-shine"></span>
          Enter Your Vault →
        </button>
      </div>
    {/if}
  </div>
</div>

<style>
  .create-wallet {
    position: relative;
    min-height: 100vh;
    background: #0A0A0F;
    overflow: hidden;
  }

  .honeycomb-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0.4;
    animation: honeycombPulse 8s ease-in-out infinite;
  }

  .hex-glow {
    animation: hexGlow 3s ease-in-out infinite;
  }

  @keyframes hexGlow {
    0%, 100% { opacity: 0.1; }
    50% { opacity: 0.3; }
  }

  @keyframes honeycombPulse {
    0%, 100% { transform: scale(1); opacity: 0.4; }
    50% { transform: scale(1.05); opacity: 0.6; }
  }

  @keyframes float {
    0%, 100% { transform: translate(var(--x), var(--y)) translateY(0px); }
    50% { transform: translate(var(--x), var(--y)) translateY(-20px); }
  }

  .particles-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .particle {
    position: absolute;
    width: 4px;
    height: 4px;
    background: radial-gradient(circle, #FFD700, transparent);
    border-radius: 50%;
    animation: particleFloat 3s ease-in-out infinite;
    box-shadow: 0 0 10px rgba(255, 215, 0, 0.6);
  }

  @keyframes particleFloat {
    0%, 100% { transform: translateY(0) scale(1); opacity: 0.3; }
    50% { transform: translateY(-30px) scale(1.5); opacity: 0.8; }
  }

  .content-wrapper {
    position: relative;
    z-index: 1;
    padding: 40px 24px;
    max-width: 440px;
    margin: 0 auto;
    min-height: 100vh;
    display: flex;
    align-items: center;
  }

  .step-container {
    width: 100%;
    text-align: center;
  }

  /* Logo Hexagon */
  .logo-hexagon {
    position: relative;
    width: 120px;
    height: 120px;
    margin: 0 auto 32px;
  }

  .hex-spinner {
    position: absolute;
    inset: 0;
    animation: spin 3s linear infinite;
  }

  .hex-icon {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 48px;
    animation: pulse 2s ease-in-out infinite;
  }

  .hex-logo-img {
    position: absolute;
    inset: 0;
    width: 80px;
    height: auto;
    margin: auto;
    filter: drop-shadow(0 0 20px rgba(255, 215, 0, 0.5));
    animation: pulse 2s ease-in-out infinite;
    z-index: 2;
  }

  .hex-logo-img-static {
    width: 100px;
    height: auto;
    filter: drop-shadow(0 0 25px rgba(255, 215, 0, 0.4));
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @keyframes pulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.1); }
  }

  .title {
    font-size: 32px;
    font-weight: 800;
    background: linear-gradient(135deg, #FFD700, #FFA500);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin: 0 0 12px 0;
    letter-spacing: -0.5px;
  }

  .gold-text {
    text-shadow: 0 0 30px rgba(255, 215, 0, 0.5);
  }

  .subtitle {
    font-size: 15px;
    color: rgba(255, 255, 255, 0.7);
    margin: 0 0 16px 0;
    line-height: 1.5;
  }

  .tech-badge {
    display: inline-block;
    padding: 6px 16px;
    background: rgba(255, 215, 0, 0.1);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 20px;
    font-size: 11px;
    font-family: 'Monaco', monospace;
    color: #FFD700;
    letter-spacing: 1px;
    margin-bottom: 32px;
  }

  .progress-hexagons {
    display: flex;
    gap: 12px;
    justify-content: center;
    margin-top: 32px;
  }

  .hex {
    width: 24px;
    height: 28px;
    background: rgba(255, 215, 0, 0.1);
    clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);
    border: 1px solid rgba(255, 215, 0, 0.3);
  }

  .hex-active {
    background: rgba(255, 215, 0, 0.3);
    border-color: #FFD700;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.6);
  }

  .hex-pulse {
    animation: hexPulse 1s ease-in-out infinite;
  }

  @keyframes hexPulse {
    0%, 100% { opacity: 0.5; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.2); }
  }

  /* Warning/Check/Success Hexagons */
  .warning-hex, .check-hex, .success-hex {
    position: relative;
    width: 100px;
    height: 100px;
    margin: 0 auto 24px;
  }

  .warning-hex svg, .check-hex svg {
    width: 100%;
    height: 100%;
  }

  .warning-icon, .check-icon, .success-icon {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 42px;
  }

  .success-hex {
    width: 120px;
    height: 120px;
  }

  .success-burst {
    animation: burstRotate 20s linear infinite;
  }

  @keyframes burstRotate {
    to { transform: rotate(360deg); }
  }

  .success-icon {
    font-size: 56px;
    animation: successPop 0.6s cubic-bezier(0.68, -0.55, 0.27, 1.55);
  }

  @keyframes successPop {
    0% { transform: scale(0); }
    100% { transform: scale(1); }
  }

  .success-rays {
    position: absolute;
    inset: -20px;
    background: radial-gradient(circle, rgba(255, 215, 0, 0.2), transparent 70%);
    animation: raysGlow 2s ease-in-out infinite;
  }

  @keyframes raysGlow {
    0%, 100% { opacity: 0.5; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.2); }
  }

  /* Seed Honeycomb Grid */
  .seed-honeycomb {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
    margin: 24px 0;
  }

  .seed-hex {
    position: relative;
    background: rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 12px;
    padding: 16px;
    animation: hexFadeIn 0.4s ease-out both;
  }

  @keyframes hexFadeIn {
    from { opacity: 0; transform: translateY(20px) scale(0.9); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  .seed-hex:hover {
    border-color: rgba(255, 215, 0, 0.5);
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.3);
  }

  .hex-content {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .word-num {
    font-size: 10px;
    color: rgba(255, 215, 0, 0.5);
    min-width: 20px;
  }

  .word-text {
    font-family: 'Monaco', monospace;
    font-size: 15px;
    font-weight: 600;
    color: #FFD700;
    text-shadow: 0 0 10px rgba(255, 215, 0, 0.5);
  }

  /* Golden Button */
  .golden-btn {
    position: relative;
    width: 100%;
    padding: 18px 32px;
    background: linear-gradient(135deg, #FFD700, #FFA500, #CD7F32);
    border: none;
    border-radius: 16px;
    font-size: 16px;
    font-weight: 700;
    color: #0A0A0F;
    cursor: pointer;
    overflow: hidden;
    transition: all 0.3s ease;
    box-shadow: 0 8px 32px rgba(255, 215, 0, 0.4);
    margin-top: 16px;
  }

  .golden-btn:hover:not(.disabled) {
    transform: translateY(-2px);
    box-shadow: 0 12px 40px rgba(255, 215, 0, 0.6);
  }

  .golden-btn.disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-shine {
    position: absolute;
    top: 0;
    left: -100%;
    width: 50%;
    height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.3), transparent);
    animation: shine 3s infinite;
  }

  @keyframes shine {
    to { left: 150%; }
  }

  .copy-btn {
    margin-top: 0;
    background: rgba(255, 215, 0, 0.1);
    color: #FFD700;
    border: 1px solid rgba(255, 215, 0, 0.3);
    box-shadow: none;
  }

  .ghost-btn {
    width: 100%;
    padding: 14px;
    background: transparent;
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 12px;
    color: #FFD700;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .ghost-btn:hover {
    background: rgba(255, 215, 0, 0.05);
    border-color: #FFD700;
  }

  /* Warning Card */
  .warning-card {
    position: relative;
    padding: 20px;
    background: rgba(255, 193, 7, 0.05);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(255, 193, 7, 0.3);
    border-radius: 16px;
    text-align: left;
    margin: 20px 0;
  }

  .warning-card h3 {
    margin: 0 0 12px 0;
    color: #FFC107;
    font-size: 16px;
  }

  .warning-card ul {
    margin: 0 0 16px 0;
    padding-left: 20px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.8);
    line-height: 1.8;
  }

  /* Input */
  .input-container {
    position: relative;
    margin: 24px 0;
  }

  .wallet-name-input {
    width: 100%;
    padding: 18px 24px;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(10px);
    border: 2px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    color: #FFD700;
    font-size: 16px;
    font-weight: 600;
    text-align: center;
    transition: all 0.3s ease;
  }

  .wallet-name-input:focus {
    outline: none;
    border-color: #FFD700;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.3);
  }

  .multi-coin-preview {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 24px 0;
  }

  .coin-preview {
    display: flex;
    align-items: center;
    gap: 12px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 12px;
    padding: 16px;
  }

  .coin-icon-preview {
    font-size: 28px;
    width: 48px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 215, 0, 0.1);
    border-radius: 12px;
  }

  .coin-info {
    flex: 1;
    min-width: 0;
  }

  .coin-name {
    font-size: 14px;
    font-weight: 700;
    color: #FFD700;
    margin-bottom: 4px;
  }

  .coin-address {
    font-size: 11px;
    font-family: 'Monaco', monospace;
    color: rgba(255, 255, 255, 0.5);
  }

  .seed-input {
    width: 100%;
    padding: 20px;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(10px);
    border: 2px solid rgba(255, 215, 0, 0.2);
    border-radius: 16px;
    color: #FFD700;
    font-family: 'Monaco', monospace;
    font-size: 14px;
    line-height: 1.8;
    resize: none;
    transition: all 0.3s ease;
  }

  .seed-input:focus {
    outline: none;
    border-color: #FFD700;
    box-shadow: 0 0 30px rgba(255, 215, 0, 0.3);
  }

  .word-counter {
    font-size: 13px;
    color: rgba(255, 215, 0, 0.6);
    font-family: 'Monaco', monospace;
    margin-top: 8px;
  }

  /* Wallet Cards */
  .wallet-cards {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin: 24px 0;
  }

  .wallet-card {
    position: relative;
    padding: 20px;
    background: rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 16px;
    text-align: left;
    overflow: hidden;
  }

  .coin-icon {
    font-size: 32px;
    margin-bottom: 8px;
  }

  .coin-label {
    font-size: 14px;
    font-weight: 600;
    color: #FFD700;
    margin-bottom: 8px;
  }

  .address-text {
    font-family: 'Monaco', monospace;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.6);
  }

  /* Security Seal */
  .security-seal {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 16px;
    background: rgba(0, 200, 100, 0.05);
    border: 1px solid rgba(0, 200, 100, 0.3);
    border-radius: 12px;
    margin: 24px 0;
  }

  .seal-icon {
    font-size: 24px;
  }

  .seal-text {
    font-size: 14px;
    color: rgba(0, 255, 150, 0.9);
    font-weight: 600;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 24px;
  }

  @media (max-width: 380px) {
    .content-wrapper {
      padding: 24px 16px;
    }

    .title {
      font-size: 26px;
    }

    .subtitle {
      font-size: 13px;
    }

    .golden-btn {
      padding: 14px 24px;
      font-size: 15px;
    }
  }
</style>
