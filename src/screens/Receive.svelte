<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import Badge from '../components/Badge.svelte';
  import { Copy, Share2, RefreshCw } from 'lucide-svelte';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';
  import { Bitcoin } from 'lucide-svelte';
  import { WalletStorageService } from '../utils/walletStorage';
  import { sessionStore } from '../stores/sessionStore';
  import QRCode from 'qrcode';

  export let selectedCoin: 'BTC' | 'ITC' = 'BTC';
  export let asset: any = null;
  export let onBack: () => void = () => {};
  
  let address = '';
  let qrCodeSVG = '';
  let copied = false;
  let loading = true;
  let generatingNewAddress = false;
  
  // Store both addresses and their indexes
  let btcAddress = '';
  let itcAddress = '';
  let btcIndex = 0;
  let itcIndex = 0;

  // Reactive statement - switches between addresses when coin changes
  $: {
    if (selectedCoin === 'BTC') {
      address = btcAddress;
    } else {
      address = itcAddress;
    }
    if (address) {
      generateQRCode();
    }
  }

  onMount(async () => {
    try {
      const activeWallet = await WalletStorageService.getActiveWallet();
      
      if (!activeWallet) {
        console.error('⚠️ No active wallet found');
        loading = false;
        return;
      }

      // Load current addresses and indexes
      btcAddress = activeWallet.btc?.address || '';
      itcAddress = activeWallet.itc?.address || '';
      btcIndex = activeWallet.btc?.receiveIndex || 0;
      itcIndex = activeWallet.itc?.receiveIndex || 0;
      
      // Set initial address based on selectedCoin
      address = selectedCoin === 'BTC' ? btcAddress : itcAddress;
      
      generateQRCode();
      loading = false;
    } catch (error) {
      console.error('❌ Failed to load wallet addresses:', error);
      loading = false;
    }
  });

  /**
   * Generate new receive address (Blue Wallet pattern)
   * CRITICAL: Each click generates a new HD address for privacy
   */
  async function generateNewAddress() {
    try {
      generatingNewAddress = true;
      
      // Get PIN from session
      const pin = $sessionStore.pin;
      if (!pin) {
        console.error('⚠️ PIN not found in session - user needs to unlock');
        alert('Please unlock wallet first');
        generatingNewAddress = false;
        return;
      }
      
      // Generate next address for selected coin
      const result = await WalletStorageService.getNextReceiveAddress(selectedCoin, pin);
      
      // Update the appropriate coin's address
      if (selectedCoin === 'BTC') {
        btcAddress = result.address;
        btcIndex = result.index;
        address = btcAddress;
      } else {
        itcAddress = result.address;
        itcIndex = result.index;
        address = itcAddress;
      }
      
      // Regenerate QR code with new address
      generateQRCode();
      
      console.log(`✅ New ${selectedCoin} address generated (Index ${result.index}):`, result.address);
      
      generatingNewAddress = false;
    } catch (error) {
      console.error('❌ Failed to generate new address:', error);
      alert('Failed to generate new address. Please try again.');
      generatingNewAddress = false;
    }
  }

  async function generateQRCode() {
    if (!address) {
      qrCodeSVG = '';
      return;
    }

    try {
      // Generate real QR code as SVG with premium styling
      qrCodeSVG = await QRCode.toString(address, {
        type: 'svg',
        width: 200,
        margin: 1,
        color: {
          dark: '#000000',  // Black modules
          light: '#FFFFFF'  // White background
        },
        errorCorrectionLevel: 'H' // High error correction for better scanning
      });
      
      console.log(`✅ QR code generated for ${selectedCoin} address:`, address.substring(0, 20) + '...');
    } catch (error) {
      console.error('❌ Failed to generate QR code:', error);
      qrCodeSVG = '<svg width="200" height="200"><text x="100" y="100" text-anchor="middle" fill="red">QR Error</text></svg>';
    }
  }

  function copyAddress() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(address);
      copied = true;
      setTimeout(() => {
        copied = false;
      }, 2000);
    }
  }

  function shareAddress() {
    if (navigator.share) {
      navigator.share({
        title: `Receive ${selectedCoin}`,
        text: `My ${selectedCoin} address: ${address}`
      });
    }
  }
</script>

<div class="receive-screen" data-testid="screen-receive">
  <HoneycombBackground />
  <!-- Header -->
  <div class="header">
    <h1 class="title">Receive {selectedCoin}</h1>
    <p class="subtitle">Share this address to receive funds</p>
  </div>

  <!-- Coin Selector -->
  <div class="coin-selector">
    <button
      class="coin-btn {selectedCoin === 'BTC' ? 'active' : ''}"
      on:click={() => selectedCoin = 'BTC'}
      data-testid="button-select-btc"
    >
      <Bitcoin size={18} strokeWidth={2.5} class="coin-icon" />
      Bitcoin
    </button>
    <button
      class="coin-btn {selectedCoin === 'ITC' ? 'active' : ''}"
      on:click={() => selectedCoin = 'ITC'}
      data-testid="button-select-itc"
    >
      <img src="/assets/itc-icon.png" alt="ITC" class="coin-icon itc-coin-icon" />
      Interchained
    </button>
  </div>

  <!-- QR Code -->
  <Card glass={true} padding="lg">
    <div class="qr-container">
      <div class="qr-code" data-testid="qr-code">
        {@html qrCodeSVG}
      </div>
    </div>
  </Card>

  <!-- Address -->
  <Card glass={true} padding="md" clickable={true} on:click={copyAddress}>
    <div class="address-container">
      <div class="address-label">
        Your {selectedCoin} Address
        {#if selectedCoin === 'BTC' && btcIndex > 0}
          <span class="address-index">#{btcIndex}</span>
        {:else if selectedCoin === 'ITC' && itcIndex > 0}
          <span class="address-index">#{itcIndex}</span>
        {/if}
      </div>
      <div class="address-text" data-testid="text-address">
        {address}
      </div>
      {#if copied}
        <div class="copied-badge">
          <Badge variant="success" icon="✓">Copied!</Badge>
        </div>
      {/if}
    </div>
  </Card>

  <!-- Warning -->
  <Card glass={true} padding="md">
    <div class="warning">
      <div class="warning-icon">⚠️</div>
      <div class="warning-text">
        Only send <strong>{selectedCoin}</strong> to this address. Sending other coins may result in permanent loss.
      </div>
    </div>
  </Card>

  <!-- Actions -->
  <div class="actions">
    <Button 
      variant="primary" 
      size="lg" 
      fullWidth={true} 
      icon={RefreshCw}
      on:click={generateNewAddress}
      disabled={generatingNewAddress}
      data-testid="button-generate-new-address"
    >
      {generatingNewAddress ? 'Generating...' : 'Generate New Address'}
    </Button>
    <div class="action-row">
      <Button 
        variant="secondary" 
        size="lg" 
        fullWidth={true} 
        icon={Copy}
        on:click={copyAddress}
        data-testid="button-copy-address"
      >
        Copy Address
      </Button>
      <Button 
        variant="secondary" 
        size="lg" 
        fullWidth={true} 
        icon={Share2}
        on:click={shareAddress}
        data-testid="button-share-address"
      >
        Share
      </Button>
    </div>
  </div>
</div>

<style>
  .receive-screen {
    position: relative;
    padding: 24px;
    margin: 0 auto;
    min-height: 100vh;
    background: #0A0A0F;
    overflow: hidden;
  }

  .header {
    text-align: center;
    margin-bottom: 24px;
    position: relative;
    z-index: 1;
  }

  .title {
    font-size: 28px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 8px 0;
  }

  .subtitle {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0;
  }

  .coin-selector {
    display: flex;
    gap: 12px;
    margin-bottom: 24px;
    position: relative;
    z-index: 1;
  }

  .coin-btn {
    flex: 1;
    padding: 12px 16px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .coin-icon {
    filter: drop-shadow(0 0 4px currentColor);
  }

  .itc-coin-icon {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    object-fit: cover;
    vertical-align: middle;
  }


  .coin-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.2);
  }

  .coin-btn.active {
    background: linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(0, 128, 255, 0.2));
    border-color: var(--accent);
    color: var(--accent);
  }

  .qr-container {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 16px;
    position: relative;
    z-index: 1;
  }

  .qr-code {
    width: 200px;
    height: 200px;
    border-radius: 16px;
    overflow: hidden;
    background: white;
    padding: 12px;
    animation: fadeIn 0.5s ease;
    box-shadow: 
      0 0 30px rgba(255, 215, 0, 0.3),
      0 10px 40px rgba(0, 0, 0, 0.4);
    border: 2px solid rgba(255, 215, 0, 0.2);
  }
  
  .qr-code :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: scale(0.9);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  .address-container {
    text-align: center;
    position: relative;
    z-index: 1;
  }

  .address-label {
    font-size: 12px;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .address-index {
    background: rgba(0, 240, 255, 0.2);
    color: var(--accent);
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
    text-transform: none;
  }

  .address-text {
    font-family: var(--font-mono);
    font-size: 13px;
    color: var(--text-primary);
    word-break: break-all;
    line-height: 1.6;
    padding: 12px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 8px;
  }

  .copied-badge {
    margin-top: 12px;
    display: flex;
    justify-content: center;
  }

  .warning {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    position: relative;
    z-index: 1;
  }

  .warning-icon {
    font-size: 24px;
    flex-shrink: 0;
  }

  .warning-text {
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .warning-text strong {
    color: var(--warning);
    font-weight: 600;
  }

  .actions {
    margin-top: 24px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    position: relative;
    z-index: 1;
  }

  .action-row {
    display: flex;
    gap: 12px;
  }

  :global(.android-skin) .receive-screen {
    background: #09090b !important;
  }

  :global(.android-skin) .coin-btn.active {
    background: rgba(255, 215, 0, 0.08) !important;
    border-color: #d4a843 !important;
    color: #d4a843 !important;
  }

  :global(.android-skin) .qr-code {
    border: 2px solid rgba(255, 215, 0, 0.3) !important;
    box-shadow:
      0 0 30px rgba(212, 168, 67, 0.15),
      0 10px 40px rgba(0, 0, 0, 0.5) !important;
  }

  :global(.android-skin) .address-text {
    background: rgba(255, 255, 255, 0.03) !important;
    word-break: break-all !important;
    overflow-wrap: anywhere !important;
  }

  :global(.android-skin) .address-index {
    background: rgba(255, 215, 0, 0.1) !important;
    color: #d4a843 !important;
  }

  @media (max-width: 400px) {
    :global(.android-skin) .address-text {
      font-size: 11px !important;
      padding: 10px !important;
      line-height: 1.5 !important;
    }
  }
</style>

