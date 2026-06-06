<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import Card from '../components/Card.svelte';
  import Button from '../components/Button.svelte';
  import Badge from '../components/Badge.svelte';
  import HoneycombBackground from '../components/HoneycombBackground.svelte';
  import BlockchainProcessingModal from '../components/BlockchainProcessingModal.svelte';
  import { CryptoService } from '../services/crypto';
  import { toastStore } from '../stores/toastStore';
  import { haptics } from '../utils/haptics';
  import { Bitcoin, Zap, ArrowRight, Crown, X } from 'lucide-svelte';
  import { WalletStorageService } from '../utils/walletStorage';
  import { ElectrumConnectionManager } from '../services/directElectrumClient';
  import { calculateFeeBreakdown, formatFeeRate, type FeeCalculation } from '../utils/fees';
  import type { CoinType } from '../utils/fees';
  import { Html5Qrcode } from 'html5-qrcode';
  import { Clipboard } from '@capacitor/clipboard';
  import { PasskeyService } from '../utils/passkey';

  export let selectedCoin: 'BTC' | 'ITC' = 'BTC';
  export let asset: any = null;
  export let onBack: () => void = () => {};

  let step = 1; // 1: Recipient, 2: Amount, 3: Confirm
  let recipient = '';
  let amount = '';
  let amountUSD = '0.00';
  let fee = 0.00001;
  let feeLevel: 'fast' | 'normal' | 'slow' = 'normal';
  let isValidAddress = false;
  let sending = false;
  
  // Premium subscription status
  let isPremium = false;
  let governanceFeeBreakdown: FeeCalculation | null = null;

  // 🚀 PREPARE PHASE - Pre-loaded UTXOs for BOTH coins (cached)
  let utxoCache: {
    BTC: { utxos: any[], loaded: boolean, loading: boolean },
    ITC: { utxos: any[], loaded: boolean, loading: boolean }
  } = {
    BTC: { utxos: [], loaded: false, loading: false },
    ITC: { utxos: [], loaded: false, loading: false }
  };
  let spendPlan: any = null; // Created in FILTER phase
  
  // Reactive: Get UTXOs for currently selected coin
  $: preparedUtxos = utxoCache[selectedCoin].utxos;
  $: loadingUtxos = utxoCache[selectedCoin].loading;

  // 🔐 PIN verification for transaction security
  let showPinPrompt = false;
  let transactionPin = '';
  let pinError = '';
  let sendUseBio = false;
  let sendAuthenticating = false;

  // 🔗 Blockchain processing modal state
  let showProcessingModal = false;
  let processingState: 'syncing' | 'privacy' | 'optimizing' | 'building' = 'syncing';

  // 💰 VWAP Prices for USD conversion
  let btcPrice = 96000; // Fallback
  let itcPrice = 0.155; // Fallback
  let pricesLoaded = false;

  // 📷 QR Scanner State
  let showQRScanner = false;
  let qrScanner: Html5Qrcode | null = null;
  let scannerError = '';

  // 🔥 FEE CALCULATION: blockchain.relayfee * multiplier
  // Safe multipliers ensure fees are always well above network minimum
  const ITC_FEE_MULTIPLIERS = {
    slow: 100,    // 100x relay fee
    normal: 500,  // 500x relay fee
    fast: 1000    // 1000x relay fee
  };
  
  const BTC_FEE_MULTIPLIERS = {
    slow: 1000,   // 1000x relay fee
    normal: 2000, // 2000x relay fee
    fast: 5000    // 5000x relay fee
  };
  
  let feeRates = {
    slow: selectedCoin === 'ITC' ? 0.1 : 1,
    normal: selectedCoin === 'ITC' ? 0.5 : 2,
    fast: selectedCoin === 'ITC' ? 1.0 : 5
  };
  let loadingFees = true;

  // Fetch blockchain.relayfee and calculate fees using multipliers
  async function fetchRealFees() {
    try {
      const client = await ElectrumConnectionManager.getInstance().getClient(selectedCoin);

      console.log(`🔍 [${selectedCoin}] Fetching blockchain.relayfee (network minimum)...`);

      // Get network minimum relay fee
      const relayFeeKb = await client.send('blockchain.relayfee', []);
      console.log(`📊 [${selectedCoin}] Network relay fee:`, relayFeeKb, 'BTC/KB');
      
      // Validate relay fee - use fallback if invalid (≤0 or unavailable)
      if (!relayFeeKb || relayFeeKb <= 0) {
        console.warn(`⚠️ [${selectedCoin}] Invalid relay fee (${relayFeeKb}), using hardcoded fallbacks`);
        throw new Error('Invalid relay fee, using fallbacks');
      }
      
      // Convert from BTC/KB to sat/vB: (BTC/KB * 100000000 sat/BTC) / 1000 vB/KB
      const relayFeeSatPerVB = relayFeeKb * 100000;
      console.log(`🔢 [${selectedCoin}] Relay fee in sat/vB:`, relayFeeSatPerVB);
      
      // Calculate fees using multipliers (blockchain.relayfee * multiplier)
      const multipliers = selectedCoin === 'ITC' ? ITC_FEE_MULTIPLIERS : BTC_FEE_MULTIPLIERS;
      
      feeRates = {
        slow: parseFloat((relayFeeSatPerVB * multipliers.slow).toFixed(3)),
        normal: parseFloat((relayFeeSatPerVB * multipliers.normal).toFixed(3)),
        fast: parseFloat((relayFeeSatPerVB * multipliers.fast).toFixed(3))
      };
      
      console.log(`✅ [${selectedCoin}] Calculated fees (sat/vB):`, feeRates);
      console.log(`✅ [${selectedCoin}] Multipliers used:`, multipliers);
      console.log(`✅ [${selectedCoin}] Safety margin: ${multipliers.slow}x - ${multipliers.fast}x above network minimum`);
      
      updateFeeEstimate();
      loadingFees = false;
    } catch (error) {
      console.error(`💥 [${selectedCoin}] fetchRealFees failed:`, error);
      
      // Fallback to hardcoded safe defaults
      feeRates = {
        slow: selectedCoin === 'ITC' ? 0.1 : 1,
        normal: selectedCoin === 'ITC' ? 0.5 : 2,
        fast: selectedCoin === 'ITC' ? 1.0 : 5
      };
      console.log(`✅ [${selectedCoin}] Using hardcoded fallback fees:`, feeRates);
      
      loadingFees = false;
      updateFeeEstimate();
    }
  }
  
  // Allow users to adjust fee rates up/down
  function adjustFee(level: 'slow' | 'normal' | 'fast', delta: number) {
    const minFee = selectedCoin === 'ITC' ? 0.001 : 0.1; // Network minimums
    const newRate = Math.max(minFee, feeRates[level] + delta);
    feeRates[level] = parseFloat(newRate.toFixed(3));
    
    // If adjusting current level, update fee immediately
    if (feeLevel === level) {
      updateFeeEstimate();
    }
    
    console.log(`🎚️ [${selectedCoin}] Adjusted ${level} fee:`, feeRates[level], 'sat/vB');
  }

  // Calculate estimated fee based on transaction size
  function updateFeeEstimate() {
    // Average P2WPKH transaction size: ~140 vBytes (1 input, 2 outputs)
    const txSizeVBytes = 140;
    const satPerVByte = feeRates[feeLevel];
    const feeSats = txSizeVBytes * satPerVByte;
    fee = feeSats / 100000000; // Convert sats to BTC/ITC
  }

  // Update fee when fee level changes
  $: if (feeLevel) {
    updateFeeEstimate();
  }

  // Fetch VWAP prices for USD conversion (consistent WebSocket VWAP for ITC)
  async function fetchPrices() {
    try {
      const { priceCacheService } = await import('../services/priceCacheService');
      
      // Ensure cache is initialized
      await priceCacheService.ensureInitialized();
      
      // Get prices from centralized cache (guaranteed valid)
      btcPrice = priceCacheService.getPrice('BTC');
      itcPrice = priceCacheService.getPrice('ITC');
      
      pricesLoaded = true;
      console.log('💰 Prices loaded - BTC:', btcPrice, 'ITC:', itcPrice);
    } catch (error) {
      console.error('Failed to fetch prices:', error);
      pricesLoaded = true; // Still mark as loaded to show fallback prices
    }
  }

  // 📷 Start QR Scanner
  async function startQRScanner() {
    try {
      showQRScanner = true;
      scannerError = '';
      
      // Wait for DOM to render
      await new Promise(resolve => setTimeout(resolve, 100));
      
      qrScanner = new Html5Qrcode("qr-reader");
      
      await qrScanner.start(
        { facingMode: "environment" }, // Use back camera
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        (decodedText) => {
          console.log('📷 QR Code scanned:', decodedText);
          recipient = decodedText.trim();
          stopQRScanner();
          haptics.success();
          toastStore.show('Address scanned!', 'success');
        },
        (errorMessage) => {
          // Scanning errors (ignore, very common)
        }
      );
    } catch (error) {
      console.error('Failed to start QR scanner:', error);
      scannerError = 'Camera access denied or not available';
      toastStore.show('Camera access required for QR scanning', 'error');
      showQRScanner = false;
    }
  }

  // 🛑 Stop QR Scanner
  async function stopQRScanner() {
    if (qrScanner) {
      try {
        await qrScanner.stop();
        qrScanner.clear();
      } catch (error) {
        console.error('Failed to stop QR scanner:', error);
      }
      qrScanner = null;
    }
    showQRScanner = false;
  }

  // 📋 Paste from Clipboard
  async function handlePaste() {
    try {
      const { value } = await Clipboard.read();
      if (value) {
        recipient = value.trim();
        haptics.success();
        toastStore.show('Address pasted!', 'success');
      } else {
        toastStore.show('Clipboard is empty', 'info');
      }
    } catch (error) {
      console.error('Failed to read clipboard:', error);
      toastStore.show('Failed to paste from clipboard', 'error');
    }
  }

  // Cleanup on unmount
  onDestroy(() => {
    if (qrScanner) {
      stopQRScanner();
    }
  });

  // 🚀 PREPARE PHASE - Fetch UTXOs for a specific coin and cache it
  async function prepareUtxosForCoin(coin: 'BTC' | 'ITC') {
    // Skip if already loaded or currently loading
    if (utxoCache[coin].loaded || utxoCache[coin].loading) {
      console.log(`⏭️ [PREPARE] ${coin} UTXOs already ${utxoCache[coin].loaded ? 'loaded' : 'loading'}, skipping...`);
      return;
    }

    try {
      utxoCache[coin].loading = true;
      console.log(`🚀 [PREPARE] Fetching ${coin} UTXOs...`);
      
      const activeWallet = await WalletStorageService.getActiveWallet();
      if (!activeWallet) {
        throw new Error('No active wallet found');
      }

      const { EncryptionService } = await import('../utils/encryption');
      const pin = localStorage.getItem('elara_pin');
      if (!pin) {
        throw new Error('PIN not found');
      }

      // Check if WIF or HD wallet
      const encryptedWif = coin === 'BTC' ? activeWallet.btc.encryptedWif : activeWallet.itc.encryptedWif;
      const isHDWallet = !encryptedWif && activeWallet.encryptedMnemonic;

      console.log(`🔍 [PREPARE] ${coin} wallet type:`, {
        hasWif: !!encryptedWif,
        isHD: isHDWallet,
        address: coin === 'BTC' ? activeWallet.btc.address : activeWallet.itc.address
      });

      let fetchedUtxos: any[] = [];

      if (isHDWallet) {
        // HD Wallet: Fetch UTXOs across all addresses
        const mnemonic = await EncryptionService.decrypt(activeWallet.encryptedMnemonic, pin);
        if (!mnemonic) throw new Error('Failed to decrypt mnemonic');

        if (coin === 'BTC') {
          const { BTCCrypto } = await import('../services/crypto/btc');
          const accountPath = activeWallet.btc.derivationPath || undefined;
          fetchedUtxos = await BTCCrypto.discoverWalletUtxos(mnemonic, accountPath);
        } else {
          const { ITCCrypto } = await import('../services/crypto/itc');
          const accountPath = activeWallet.itc.derivationPath || undefined;
          fetchedUtxos = await ITCCrypto.discoverWalletUtxos(mnemonic, accountPath);
        }
      } else {
        // WIF Wallet: Fetch UTXOs from single address
        const fromAddress = coin === 'BTC' ? activeWallet.btc.address : activeWallet.itc.address;
        const client = await ElectrumConnectionManager.getInstance().getClient(coin);
        
        const rawUtxos = await client.listUnspent(fromAddress);
        fetchedUtxos = rawUtxos.map((u: any) => ({
          txid: u.tx_hash,
          vout: u.tx_pos,
          value: u.value,
          address: fromAddress,
          path: "m/single-key"
        }));
      }

      const totalValue = fetchedUtxos.reduce((sum, u) => sum + u.value, 0);
      console.log(`✅ [PREPARE] ${coin}: ${fetchedUtxos.length} UTXOs, ${(totalValue / 1e8).toFixed(8)} ${coin}`);
      
      // Update cache
      utxoCache[coin] = {
        utxos: fetchedUtxos,
        loaded: true,
        loading: false
      };
    } catch (error) {
      console.error(`❌ [PREPARE] Failed to fetch ${coin} UTXOs:`, error);
      utxoCache[coin].loading = false;
      const msg = error?.message || String(error);
      toastStore.show(`${coin} error: ${msg}`, 'error');
    }
  }

  // Track mount completion and coin changes
  let mountComplete = false;
  let previousCoin: 'BTC' | 'ITC' | null = null;

  // Fetch fees and block watch-only wallets on mount
  onMount(async () => {
    const activeWallet = await WalletStorageService.getActiveWallet();
    if (activeWallet?.watchOnly) {
      toastStore.error('Watch-only wallets cannot send transactions');
      onBack();
      return;
    }

    // Check premium status
    isPremium = await WalletStorageService.isPremiumActive();
    console.log('💎 Premium status:', isPremium);

    // 🚀 PREPARE PHASE - Fetch BOTH coins' UTXOs in parallel + fees + prices
    console.log('🚀 [PREPARE] Pre-fetching BTC and ITC UTXOs in parallel...');
    await Promise.all([
      prepareUtxosForCoin('BTC'),
      prepareUtxosForCoin('ITC'),
      fetchRealFees(),
      fetchPrices()
    ]);
    
    console.log('✅ [PREPARE] All assets cached!', {
      BTC: `${utxoCache.BTC.utxos.length} UTXOs`,
      ITC: `${utxoCache.ITC.utxos.length} UTXOs`
    });
    
    // Mark mount complete and set baseline coin
    previousCoin = selectedCoin;
    mountComplete = true;
  });

  // 🔄 When coin switches, use cache (no refetch needed!)
  $: if (mountComplete && previousCoin && selectedCoin !== previousCoin) {
    console.log(`🔄 Coin switched from ${previousCoin} to ${selectedCoin}`);
    console.log(`✅ ${selectedCoin} cache: ${preparedUtxos.length} UTXOs (${loadingUtxos ? 'loading...' : 'ready'})`);
    previousCoin = selectedCoin;
    fetchRealFees(); // Different fee markets for BTC vs ITC
  }

  // 💰 Reactive USD calculations
  $: currentPrice = selectedCoin === 'BTC' ? btcPrice : itcPrice;
  $: amountCrypto = parseFloat(amount) || 0;
  $: amountUSDValue = (amountCrypto * currentPrice);
  $: feeUSD = (fee * currentPrice);
  $: governanceFeeUSD = governanceFeeBreakdown ? (governanceFeeBreakdown.feeAmount * currentPrice) : 0;
  $: totalCrypto = amountCrypto + (governanceFeeBreakdown?.feeAmount || 0) + fee;
  $: totalUSD = (totalCrypto * currentPrice);
  
  $: {
    // Update USD display for Step 2
    amountUSD = amountUSDValue.toFixed(2);
  }

  $: {
    // Validate address when recipient changes
    if (recipient.length > 0) {
      isValidAddress = CryptoService.validateAddress(recipient, selectedCoin);
    } else {
      isValidAddress = false;
    }
  }

  $: {
    // Calculate USD value
    const numAmount = parseFloat(amount) || 0;
    const price = selectedCoin === 'BTC' ? 92040 : 0.150;
    amountUSD = (numAmount * price).toFixed(2);
    
    // Calculate governance fee breakdown
    if (numAmount > 0) {
      governanceFeeBreakdown = calculateFeeBreakdown(numAmount, selectedCoin as CoinType, isPremium);
    } else {
      governanceFeeBreakdown = null;
    }
  }

  function handleContinueToAmount() {
    if (!isValidAddress) return;
    // Pre-flight balance check
    const cache = utxoCache[selectedCoin];
    if (cache.loaded && cache.utxos.length === 0) {
      toastStore.error(`No ${selectedCoin} balance found on this wallet. Add funds before sending.`);
      return;
    }
    step = 2;
  }

  // 🔍 FILTER PHASE - Create SpendPlan using pre-loaded UTXOs
  async function handleContinueToConfirm() {
    if (parseFloat(amount) <= 0) return;

    try {
      // 🎬 Show processing modal immediately + track start time for minimum display
      const modalStartTime = Date.now();
      showProcessingModal = true;
      processingState = 'syncing';
      haptics.medium();
      
      // 🔄 Wait for PREPARE phase if still loading UTXOs (edge case: user clicks too fast)
      if (loadingUtxos) {
        console.log('🔍 [FILTER] Waiting for PREPARE phase to complete...');
        // Poll until UTXOs are loaded (max 60 seconds - BIP44 standard 20+20 addresses)
        const startTime = Date.now();
        while (loadingUtxos && Date.now() - startTime < 60000) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        if (loadingUtxos) {
          toastStore.show('UTXO discovery timed out. Please try again.', 'error');
          showProcessingModal = false;
          return;
        }
      }
      
      // ✅ UTXOs ready, proceed with FILTER phase
      console.log('🔍 [FILTER] Creating SpendPlan for amount:', amount, selectedCoin);
      console.log('🔍 [FILTER] Prepared UTXOs:', preparedUtxos.length, 'UTXOs');
      
      // 🚨 CRITICAL CHECK: If no UTXOs, something went wrong
      if (preparedUtxos.length === 0) {
        console.error('❌ [FILTER] No UTXOs available!');
        console.error('   UTXO Cache Status:', {
          BTC: { loaded: utxoCache.BTC.loaded, loading: utxoCache.BTC.loading, count: utxoCache.BTC.utxos.length },
          ITC: { loaded: utxoCache.ITC.loaded, loading: utxoCache.ITC.loading, count: utxoCache.ITC.utxos.length }
        });
        console.error('   Selected Coin:', selectedCoin);
        console.error('   Prepared UTXOs:', preparedUtxos);
        toastStore.show(`No UTXOs found for ${selectedCoin}. Your wallet may be empty or still syncing.`, 'error');
        showProcessingModal = false;
        return;
      }
      
      // 🛡️ State: Applying privacy techniques (0.4s delay for UX)
      processingState = 'privacy';
      await new Promise(resolve => setTimeout(resolve, 400));
      
      // Calculate total amount needed (recipient + governance fee + network fee)
      const amountBTC = parseFloat(amount);
      const amountSats = Math.round(amountBTC * 1e8);
      
      // Calculate governance fee
      const governanceFeeBTC = governanceFeeBreakdown?.feeAmount || 0;
      const governanceFeeSats = Math.round(governanceFeeBTC * 1e8);
      
      // Calculate network fee (estimate based on fee rate)
      const satPerVByte = feeRates[feeLevel];
      const estimatedVbytes = 140; // Average P2WPKH transaction size
      const networkFeeSats = Math.ceil(estimatedVbytes * satPerVByte);
      
      const totalNeededSats = amountSats + governanceFeeSats + networkFeeSats;
      console.log('🔍 [FILTER] Total needed:', totalNeededSats, 'sats (amount:', amountSats, '+ gov:', governanceFeeSats, '+ network:', networkFeeSats, ')');
      
      // Check if we have enough UTXOs
      const totalAvailable = preparedUtxos.reduce((sum, u) => sum + u.value, 0);
      console.log('🔍 [FILTER] Total available:', totalAvailable, 'sats');
      
      if (totalAvailable < totalNeededSats) {
        toastStore.show('Insufficient funds for this transaction', 'error');
        showProcessingModal = false;
        return;
      }
      
      // ⚡ State: Optimizing transaction (0.4s delay for UX)
      processingState = 'optimizing';
      await new Promise(resolve => setTimeout(resolve, 400));
      
      // Select UTXOs (largest-first)
      const sorted = [...preparedUtxos].sort((a, b) => b.value - a.value);
      const selected: any[] = [];
      let total = 0;
      
      for (const u of sorted) {
        selected.push(u);
        total += u.value;
        
        // Recalculate fee with actual input count
        const inputCount = selected.length;
        const outputCount = 2; // recipient + change
        const actualVbytes = 10 + inputCount * 68 + outputCount * 31;
        const actualNetworkFee = Math.ceil(actualVbytes * satPerVByte);
        
        if (total >= amountSats + governanceFeeSats + actualNetworkFee) {
          // 🔒 State: Building secure payload (0.5s delay for UX)
          processingState = 'building';
          await new Promise(resolve => setTimeout(resolve, 500));
          
          // Create SpendPlan
          spendPlan = {
            inputs: selected,
            recipientAmount: amountSats,
            governanceFee: governanceFeeSats,
            networkFee: actualNetworkFee,
            totalDeducted: amountSats + governanceFeeSats + actualNetworkFee,
            change: total - (amountSats + governanceFeeSats + actualNetworkFee),
            isValid: true
          };
          
          // Update displayed fee to match actual calculation
          fee = actualNetworkFee / 1e8;
          
          console.log('✅ [FILTER] SpendPlan created:', spendPlan);
          
          // ✨ Ensure minimum modal display time (2.5s) so users appreciate the beautiful animation
          const minDisplayTime = 2500; // milliseconds
          const elapsedTime = Date.now() - modalStartTime;
          const remainingTime = Math.max(0, minDisplayTime - elapsedTime);
          
          if (remainingTime > 0) {
            console.log(`⏱️ [FILTER] Showing modal for ${remainingTime}ms more (total: ${minDisplayTime}ms)`);
            await new Promise(resolve => setTimeout(resolve, remainingTime));
          }
          
          // Close modal and navigate to confirmation screen
          showProcessingModal = false;
          haptics.success();
          step = 3;
          return;
        }
      }
      
      showProcessingModal = false;
      toastStore.show('Unable to create transaction with available UTXOs', 'error');
    } catch (error) {
      console.error('❌ [FILTER] Failed to create SpendPlan:', error);
      showProcessingModal = false;
      toastStore.show('Failed to prepare transaction', 'error');
    }
  }

  function handleBack() {
    if (step > 1) {
      step--;
    }
  }

  function setMaxAmount() {
    const cache = utxoCache[selectedCoin];
    if (!cache.loaded || cache.utxos.length === 0) {
      toastStore.error(`No ${selectedCoin} balance available yet.`);
      return;
    }

    const utxos = cache.utxos;
    const totalSats = utxos.reduce((sum: number, u: any) => sum + (u.value || 0), 0);
    const inputCount = utxos.length;
    const govRate = isPremium ? 0 : 0.01;
    const outputCount = isPremium ? 1 : 2;
    const estimatedVbytes = 10 + inputCount * 68 + outputCount * 31;
    const networkFeeSats = Math.ceil(estimatedVbytes * feeRates[feeLevel]);
    const spendableSats = totalSats - networkFeeSats;

    if (spendableSats <= 0) {
      toastStore.error(`Balance too low to cover network fees.`);
      return;
    }

    const maxRecipientSats = Math.floor(spendableSats / (1 + govRate));
    const maxBTC = maxRecipientSats / 1e8;

    amount = maxBTC.toFixed(8).replace(/\.?0+$/, '');
    updateAmountUSD();
  }

  // 🔐 Show PIN prompt when user clicks Send
  async function handleSend() {
    transactionPin = '';
    pinError = '';
    sendUseBio = false;
    showPinPrompt = true;

    const bioAvailable = await PasskeyService.isPlatformAuthenticatorAvailable();
    const bioEnabled = PasskeyService.isPasskeyEnabled();
    if (bioAvailable && bioEnabled) {
      sendUseBio = true;
      setTimeout(() => triggerSendBiometric(), 300);
    }
  }

  async function triggerSendBiometric() {
    try {
      sendAuthenticating = true;
      await PasskeyService.authenticateWithPasskey();
      haptics.success();
      showPinPrompt = false;
      await broadcastTransaction();
    } catch {
      haptics.error();
      sendUseBio = false;
      pinError = 'Biometric failed — enter your PIN';
    } finally {
      sendAuthenticating = false;
    }
  }

  // ✅ Validate PIN and proceed with transaction
  async function handlePinSubmit() {
    const storedPin = localStorage.getItem('elara_pin');
    
    if (!storedPin) {
      pinError = 'PIN not found. Please unlock wallet.';
      return;
    }

    if (transactionPin !== storedPin) {
      pinError = 'Incorrect PIN. Please try again.';
      transactionPin = '';
      haptics.error();
      return;
    }

    // ✅ PIN correct - proceed with transaction
    showPinPrompt = false;
    await broadcastTransaction();
  }

  // ⚡ FINALIZE PHASE - Navigate to Dashboard immediately, broadcast in background
  async function broadcastTransaction() {
    sending = true;
    haptics.medium();

    const sendAmount = amount;
    const sendRecipient = recipient;
    const sendCoin = selectedCoin;

    // 🚀 INSTANT NAVIGATION - Go to Dashboard now, transaction continues in background
    console.log('⚡ [FINALIZE] Navigating to Dashboard immediately...');
    onBack(); // Navigate to Dashboard instantly

    // 🔥 Background transaction broadcast
    (async () => {
      try {
        console.log('🚀 [FINALIZE] Broadcasting transaction in background...');
        console.log('📋 Coin:', sendCoin);
        console.log('📋 To:', sendRecipient);
        console.log('📋 Amount:', sendAmount);
        console.log('📋 Fee Level:', feeLevel);
        console.log('📋 Fee Rate:', feeRates[feeLevel], 'sat/vB');

        // Get active wallet
        const activeWallet = await WalletStorageService.getActiveWallet();
        if (!activeWallet) {
          throw new Error('No active wallet found');
        }

        if (activeWallet.watchOnly) {
          throw new Error('Watch-only wallets cannot send transactions');
        }

        // Get address for selected coin
        const fromAddress = sendCoin === 'BTC' ? activeWallet.btc.address : activeWallet.itc.address;
        console.log('🔑 Wallet Address:', fromAddress);
        console.log('🔑 Selected Coin:', sendCoin);

        // Get PIN to decrypt mnemonic or WIF
        const pin = localStorage.getItem('elara_pin');
        if (!pin) {
          throw new Error('PIN not found - please unlock wallet');
        }

        const { EncryptionService } = await import('../utils/encryption');
        
        // 🔑 Check for WIF key first (WIF imports don't have mnemonics)
        let privateKeyHex: string;
        let mnemonic: string | null = null;
        const encryptedWif = sendCoin === 'BTC' ? activeWallet.btc.encryptedWif : activeWallet.itc.encryptedWif;
      
        if (encryptedWif) {
          // WIF-based wallet: Decrypt WIF and extract private key
          console.log('🔑 Using WIF key for signing');
          const wif = await EncryptionService.decrypt(encryptedWif, pin);
          if (!wif) {
            throw new Error('Failed to decrypt WIF key');
          }
          
          if (sendCoin === 'BTC') {
            const { BTCCrypto } = await import('../services/crypto/btc');
            const keys = BTCCrypto.importFromWIF(wif);
            privateKeyHex = keys.privateKey;
          } else {
            const { ITCCrypto } = await import('../services/crypto/itc');
            const keys = ITCCrypto.importFromWIF(wif);
            privateKeyHex = keys.privateKey;
          }
          console.log('✅ WIF decrypted and private key extracted');
        } else if (activeWallet.encryptedMnemonic && activeWallet.encryptedMnemonic.trim()) {
          // Mnemonic-based wallet: Decrypt mnemonic and derive key
          console.log('🔑 Using mnemonic for key derivation');
          mnemonic = await EncryptionService.decrypt(activeWallet.encryptedMnemonic, pin);
          if (!mnemonic) {
            throw new Error('Failed to decrypt wallet mnemonic');
          }
          
          console.log('🔐 Mnemonic decrypted');
          
          // Derive private key for selected coin (with custom path if legacy wallet)
          if (sendCoin === 'BTC') {
            const { BTCCrypto } = await import('../services/crypto/btc');
            const keys = BTCCrypto.walletFromMnemonic(mnemonic, 0);
            privateKeyHex = keys.privateKey;
          } else {
            const { ITCCrypto } = await import('../services/crypto/itc');
            const customPath = activeWallet.itc.derivationPath;
            if (customPath) {
              console.log('🔑 Using custom ITC derivation path:', customPath);
            }
            const keys = ITCCrypto.walletFromMnemonic(mnemonic, 0, customPath);
            privateKeyHex = keys.privateKey;
          }
        } else {
          throw new Error('No private key available - wallet has neither WIF nor mnemonic');
        }

        console.log('🔐 Private key ready (length:', privateKeyHex.length, 'chars)');

        // 🔥 REAL TRANSACTION BROADCAST (with HD change address privacy)
        let txid: string;

          if (sendCoin === 'BTC') {
          const { BTCCrypto } = await import('../services/crypto/btc');
          
          // Compute account root path from stored derivationPath
          let accountPath: string | undefined;
          if (activeWallet.btc.derivationPath) {
            if (activeWallet.btc.derivationPath.endsWith('/0')) {
              const parts = activeWallet.btc.derivationPath.split('/');
              accountPath = parts.slice(0, -1).join('/');
            } else {
              accountPath = activeWallet.btc.derivationPath;
            }
          }
          
          if (mnemonic) {
            // HD Wallet mode - ⚡ USE CACHED UTXOs for instant broadcast
            console.log('⚡ Calling BTCCrypto.sendTransaction (MULTI-KEY HD) with CACHED UTXOs...');
            txid = await BTCCrypto.sendTransaction(
              sendRecipient,
              parseFloat(sendAmount),
              mnemonic,
              feeRates[feeLevel],
              activeWallet.btc.changeIndex || 0,
              accountPath,
              undefined,
              utxoCache.BTC.utxos  // ⚡ Pass pre-fetched UTXOs for INSTANT broadcast
            );
          } else {
            // WIF mode - ⚡ USE CACHED UTXOs for LIGHTNING SPEED
            console.log('⚡ Calling BTCCrypto.sendTransaction (WIF/Single-Key) with CACHED UTXOs...');
            txid = await BTCCrypto.sendTransaction(
              sendRecipient,
              parseFloat(sendAmount),
              privateKeyHex,
              feeRates[feeLevel],
              undefined,
              undefined,
              fromAddress,
              utxoCache.BTC.utxos  // ⚡ Pass pre-fetched UTXOs for INSTANT broadcast
            );
          }
          console.log('✅ BTC Transaction broadcast! TXID:', txid);
        } else {
          const { ITCCrypto } = await import('../services/crypto/itc');
          
          // Compute account root path from stored derivationPath
          let accountPath: string | undefined;
          if (activeWallet.itc.derivationPath) {
            if (activeWallet.itc.derivationPath.endsWith('/0')) {
              const parts = activeWallet.itc.derivationPath.split('/');
              accountPath = parts.slice(0, -1).join('/');
            } else {
              accountPath = activeWallet.itc.derivationPath;
            }
          }
          
          if (mnemonic) {
            // HD Wallet mode - ⚡ USE CACHED UTXOs for instant broadcast
            console.log('⚡ Calling ITCCrypto.sendTransaction (MULTI-KEY HD) with CACHED UTXOs...');
            txid = await ITCCrypto.sendTransaction(
              sendRecipient,
              parseFloat(sendAmount),
              mnemonic,
              feeRates[feeLevel],
              activeWallet.itc.changeIndex || 0,
              accountPath,
              undefined,
              utxoCache.ITC.utxos  // ⚡ Pass pre-fetched UTXOs for INSTANT broadcast
            );
          } else {
            // WIF mode - ⚡ USE CACHED UTXOs for LIGHTNING SPEED
            console.log('⚡ Calling ITCCrypto.sendTransaction (WIF/Single-Key) with CACHED UTXOs...');
            txid = await ITCCrypto.sendTransaction(
              sendRecipient,
              parseFloat(sendAmount),
              privateKeyHex,
              feeRates[feeLevel],
              undefined,
              undefined,
              fromAddress,
              utxoCache.ITC.utxos  // ⚡ Pass pre-fetched UTXOs for INSTANT broadcast
            );
          }
          console.log('✅ ITC Transaction broadcast! TXID:', txid);
        }

        console.log('🎉 Transaction successful!');
        console.log('🔗 TXID:', txid);

        // 🔄 Increment change address index for privacy
        try {
          const newChangeIndex = await WalletStorageService.incrementChangeIndex(sendCoin);
          console.log(`🔄 Change address index incremented to ${newChangeIndex}`);
        } catch (error) {
          console.error('⚠️ Failed to increment change index:', error);
        }

        // 🔄 Trigger indexer rebuild in background
        try {
          const { TransactionIndexer } = await import('../services/transactionIndexer');
          TransactionIndexer.rebuildTransactionIndex(sendCoin).then(() => {
            console.log('✅ Transaction indexer rebuild complete');
          }).catch(err => {
            console.error('⚠️ Indexer rebuild failed:', err);
          });
        } catch (error) {
          console.error('⚠️ Failed to trigger indexer rebuild:', error);
        }

        // ✅ Show success toast on Dashboard
        haptics.success();
        toastStore.show(`Sent ${sendAmount} ${sendCoin}! TXID: ${txid.substring(0, 16)}...`, 'success', 6000);
        
      } catch (error) {
        console.error('❌ [FINALIZE] Transaction failed:', error);
        haptics.error();
        toastStore.show(`Transaction failed: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error', 6000);
      }
    })(); // End of background async IIFE
  }
</script>

<div class="send-screen" data-testid="screen-send">
  <!-- Honeycomb Background -->
  <HoneycombBackground />

  <!-- Header -->
  <div class="header">
    <button class="back-btn" on:click={handleBack} data-testid="button-back">
      {#if step > 1}←{/if}
    </button>
    <h1 class="title">Send {selectedCoin}</h1>
    <div class="step-indicator">Step {step}/3</div>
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

  {#if step === 1}
    <!-- Step 1: Recipient -->
    <Card glass={true} padding="lg">
      <div class="input-section">
        <label class="input-label">Recipient Address</label>
        <input
          type="text"
          class="input-field"
          placeholder={selectedCoin === 'BTC' ? 'bc1q...' : 'itc1q...'}
          bind:value={recipient}
          data-testid="input-recipient"
        />
        {#if recipient.length > 0}
          <div class="validation">
            {#if isValidAddress}
              <Badge variant="success" icon="✓">Valid Address</Badge>
            {:else}
              <Badge variant="danger" icon="✗">Invalid Address</Badge>
            {/if}
          </div>
        {/if}
      </div>
    </Card>

    <div class="quick-actions">
      <button class="action-btn" on:click={startQRScanner} data-testid="button-scan-qr">
        <span class="action-icon">📷</span>
        <span class="action-label">Scan QR</span>
      </button>
      <button class="action-btn" on:click={handlePaste} data-testid="button-paste">
        <span class="action-icon">📋</span>
        <span class="action-label">Paste</span>
      </button>
      <!-- TODO: Contacts feature coming in v3 -->
      <!-- <button class="action-btn" data-testid="button-contacts">
        <span class="action-icon">👥</span>
        <span class="action-label">Contacts</span>
      </button> -->
    </div>

    <Button
      variant="primary"
      size="lg"
      fullWidth={true}
      disabled={!isValidAddress}
      on:click={handleContinueToAmount}
      data-testid="button-continue-amount"
    >
      Continue
    </Button>

  {:else if step === 2}
    <!-- Step 2: Amount -->
    <Card glass={true} padding="lg">
      <div class="amount-section">
        <label class="input-label">Amount</label>
        <div class="amount-input-container">
          <input
            type="number"
            class="amount-input"
            placeholder="0.00"
            bind:value={amount}
            data-testid="input-amount"
          />
          <span class="currency">{selectedCoin}</span>
        </div>
        <div class="amount-usd">≈ ${amountUSD} USD</div>
        <button class="max-btn" on:click={setMaxAmount} data-testid="button-max">
          MAX
        </button>
      </div>
    </Card>

    <Card glass={true} padding="md">
      <div class="fee-section">
        <div class="fee-label">Network Fee {loadingFees ? '(Loading...)' : ''}</div>
        <div class="fee-options">
          <button
            class="fee-option {feeLevel === 'slow' ? 'active' : ''}"
            on:click={() => feeLevel = 'slow'}
            disabled={loadingFees}
            data-testid="fee-slow"
          >
            <div class="fee-speed">🐢 Slow</div>
            <div class="fee-rate-with-controls">
              <button class="fee-adjust" on:click|stopPropagation={() => adjustFee('slow', -0.1)}>−</button>
              <span>{feeRates.slow} sat/vB</span>
              <button class="fee-adjust" on:click|stopPropagation={() => adjustFee('slow', 0.1)}>+</button>
            </div>
            <div class="fee-value">{(140 * feeRates.slow / 100000000).toFixed(8)} {selectedCoin}</div>
          </button>
          <button
            class="fee-option {feeLevel === 'normal' ? 'active' : ''}"
            on:click={() => feeLevel = 'normal'}
            disabled={loadingFees}
            data-testid="fee-normal"
          >
            <div class="fee-speed">⚡ Fast</div>
            <div class="fee-rate-with-controls">
              <button class="fee-adjust" on:click|stopPropagation={() => adjustFee('normal', -0.1)}>−</button>
              <span>{feeRates.normal} sat/vB</span>
              <button class="fee-adjust" on:click|stopPropagation={() => adjustFee('normal', 0.1)}>+</button>
            </div>
            <div class="fee-value">{(140 * feeRates.normal / 100000000).toFixed(8)} {selectedCoin}</div>
          </button>
          <button
            class="fee-option {feeLevel === 'fast' ? 'active' : ''}"
            on:click={() => feeLevel = 'fast'}
            disabled={loadingFees}
            data-testid="fee-fast"
          >
            <div class="fee-speed">🚀 Fastest</div>
            <div class="fee-rate-with-controls">
              <button class="fee-adjust" on:click|stopPropagation={() => adjustFee('fast', -0.1)}>−</button>
              <span>{feeRates.fast} sat/vB</span>
              <button class="fee-adjust" on:click|stopPropagation={() => adjustFee('fast', 0.1)}>+</button>
            </div>
            <div class="fee-value">{(140 * feeRates.fast / 100000000).toFixed(8)} {selectedCoin}</div>
          </button>
        </div>
        <div class="fee-note">~Dynamic network fees with proven fallbacks • Tap +/− to fine-tune</div>
      </div>
    </Card>

    <!-- 🔍 UTXO Status Indicator -->
    {#if loadingUtxos}
      <div class="utxo-status loading">
        <div class="utxo-spinner"></div>
        <span>Loading wallet data...</span>
      </div>
    {:else if preparedUtxos.length === 0}
      <div class="utxo-status warning">
        <span>⚠️ No UTXOs found - Check your balance</span>
      </div>
    {:else}
      <div class="utxo-status success">
        <div class="utxo-status-content">
          <span>✅ {preparedUtxos.length} UTXO(s) ready ({(preparedUtxos.reduce((sum, u) => sum + u.value, 0) / 1e8).toFixed(8)} {selectedCoin})</span>
          <div class="lightning-badge">⚡ LIGHTNING MODE</div>
        </div>
      </div>
    {/if}

    <Button
      variant="primary"
      size="lg"
      fullWidth={true}
      disabled={parseFloat(amount) <= 0 || loadingUtxos || preparedUtxos.length === 0}
      on:click={handleContinueToConfirm}
      data-testid="button-continue-confirm"
    >
      {loadingUtxos ? 'Loading wallet...' : preparedUtxos.length === 0 ? 'No funds available' : 'Continue'}
    </Button>

  {:else if step === 3}
    <!-- Step 3: Confirm - PREMIUM BREAKDOWN -->
    <div class="confirm-header">
      <div class="confirm-title-section">
        <h2 class="confirm-title">Review & Confirm</h2>
        <p class="confirm-subtitle">Double-check all details before sending</p>
      </div>
    </div>

    <!-- Main Amount Card -->
    <Card glass={true} padding="xl">
      <div class="amount-showcase">
        <div class="amount-label">You're Sending</div>
        <div class="amount-crypto" data-testid="text-confirm-amount">
          {amountCrypto.toFixed(8)} <span class="coin-badge">{selectedCoin}</span>
        </div>
        <div class="amount-usd-large">
          ${amountUSDValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
        </div>
        <div class="vwap-indicator">
          <div class="vwap-dot"></div>
          Live VWAP Price
        </div>
      </div>
    </Card>

    <!-- Recipient Card -->
    <Card glass={true} padding="md">
      <div class="recipient-card">
        <div class="recipient-label">To Address</div>
        <div class="recipient-address monospace" data-testid="text-confirm-recipient">
          {recipient.substring(0, 20)}...{recipient.substring(recipient.length - 16)}
        </div>
      </div>
    </Card>

    <!-- Fee Breakdown Card -->
    <Card glass={true} padding="lg">
      <div class="breakdown-section">
        <h3 class="breakdown-title">Transaction Breakdown</h3>
        
        <!-- Recipient Amount -->
        <div class="breakdown-row recipient-row">
          <div class="breakdown-label">
            <div class="label-icon">→</div>
            Recipient Receives
          </div>
          <div class="breakdown-value">
            <div class="value-crypto">{amountCrypto.toFixed(8)} {selectedCoin}</div>
            <div class="value-usd">${amountUSDValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
        </div>

        <div class="breakdown-divider"></div>

        <!-- Governance Fee -->
        {#if governanceFeeBreakdown}
          {#if isPremium}
            <div class="breakdown-row premium-row">
              <div class="breakdown-label">
                <Crown size={14} strokeWidth={2.5} class="premium-icon" />
                Governance Fee
              </div>
              <div class="breakdown-value premium-value">
                <div class="value-crypto premium-text">0.00000000 {selectedCoin}</div>
                <div class="value-usd premium-badge-inline">✨ Premium</div>
              </div>
            </div>
          {:else}
            <div class="breakdown-row fee-row">
              <div class="breakdown-label">
                <div class="label-icon">+</div>
                Governance Fee ({formatFeeRate(selectedCoin)})
              </div>
              <div class="breakdown-value">
                <div class="value-crypto fee-crypto">+{governanceFeeBreakdown.feeAmount.toFixed(8)} {selectedCoin}</div>
                <div class="value-usd fee-usd">+${governanceFeeUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</div>
              </div>
            </div>
            <div class="premium-upsell">
              <Crown size={12} strokeWidth={2.5} />
              <span>Go Premium for zero fees — only $0.99/month</span>
            </div>
          {/if}
          <div class="breakdown-divider"></div>
        {/if}

        <!-- Network Fee -->
        <div class="breakdown-row fee-row">
          <div class="breakdown-label">
            <div class="label-icon">+</div>
            Network Fee ({feeLevel === 'fast' ? '⚡ Fast' : feeLevel === 'slow' ? '🐢 Slow' : '⏱ Normal'})
          </div>
          <div class="breakdown-value">
            <div class="value-crypto fee-crypto">+{fee.toFixed(8)} {selectedCoin}</div>
            <div class="value-usd fee-usd">+${feeUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</div>
          </div>
        </div>

        <div class="breakdown-divider-thick"></div>

        <!-- Total -->
        <div class="breakdown-row total-row">
          <div class="breakdown-label total-label">
            <div class="label-icon total-icon">Σ</div>
            Total from Wallet
          </div>
          <div class="breakdown-value total-value">
            <div class="value-crypto total-crypto">{totalCrypto.toFixed(8)} {selectedCoin}</div>
            <div class="value-usd total-usd">${totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
        </div>
      </div>
    </Card>

    <Card glass={true} padding="md">
      <div class="warning">
        <div class="warning-icon">⚠️</div>
        <div class="warning-text">
          Double-check the recipient address. Cryptocurrency transactions cannot be reversed.
        </div>
      </div>
    </Card>

    <Button
      variant="primary"
      size="lg"
      fullWidth={true}
      disabled={sending}
      on:click={handleSend}
      data-testid="button-confirm-send"
    >
      {sending ? 'Sending...' : 'Confirm & Send'}
    </Button>
  {/if}

  <!-- QR Scanner Modal -->
  {#if showQRScanner}
    <div class="qr-scanner-modal">
      <div class="qr-scanner-container">
        <div class="qr-scanner-header">
          <h3 class="qr-scanner-title">Scan QR Code</h3>
          <button class="qr-close-btn" on:click={stopQRScanner} data-testid="button-close-qr">
            <X size={24} strokeWidth={2.5} />
          </button>
        </div>
        
        <div class="qr-scanner-content">
          {#if scannerError}
            <div class="qr-error">
              <p>{scannerError}</p>
              <Button variant="secondary" on:click={stopQRScanner}>Close</Button>
            </div>
          {:else}
            <div id="qr-reader" class="qr-reader"></div>
            <p class="qr-hint">Point camera at QR code</p>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  <!-- 🔗 Blockchain Processing Modal -->
  {#if showProcessingModal}
    <BlockchainProcessingModal currentState={processingState} />
  {/if}

  <!-- 🔐 PIN / Biometric Verification Modal -->
  {#if showPinPrompt}
    <div class="pin-modal-overlay" data-testid="modal-pin-verify">
      <div class="pin-modal-container">
        <div class="pin-modal-header">
          <h3 class="pin-modal-title">{sendUseBio ? 'Biometric Verify' : 'Verify PIN to Send'}</h3>
          <div class="security-badge">
            <span class="security-icon">🔒</span>
            <span class="security-text">Secure Transaction</span>
          </div>
        </div>

        <div class="pin-modal-content">
          {#if sendUseBio}
            <!-- Biometric view -->
            <div class="send-bio-view">
              <button
                class="send-bio-icon-btn {sendAuthenticating ? 'pulsing' : ''}"
                on:click={triggerSendBiometric}
                disabled={sendAuthenticating}
                data-testid="button-send-biometric"
              >
                <span style="font-size:48px">🔐</span>
              </button>
              <p class="send-bio-status">
                {sendAuthenticating ? 'Verifying…' : 'Tap to authorise with Face ID / Touch ID'}
              </p>
              {#if pinError}
                <div class="pin-error" data-testid="text-pin-error">
                  <span class="error-icon">⚠️</span>
                  {pinError}
                </div>
              {/if}
              <button
                class="send-use-pin-link"
                on:click={() => { sendUseBio = false; pinError = ''; }}
                data-testid="button-send-use-pin"
              >
                Use PIN instead
              </button>
            </div>
            <Button
              variant="secondary"
              size="lg"
              fullWidth={true}
              on:click={() => { showPinPrompt = false; transactionPin = ''; pinError = ''; sendUseBio = false; }}
              data-testid="button-cancel-pin"
            >
              Cancel
            </Button>
          {:else}
            <!-- PIN input view -->
            <p class="pin-instruction">Enter your 6-digit PIN to authorize this transaction</p>
            
            <input
              type="password"
              inputmode="numeric"
              maxlength="6"
              class="pin-input"
              placeholder="••••••"
              bind:value={transactionPin}
              on:input={() => pinError = ''}
              autofocus
              data-testid="input-transaction-pin"
            />
            
            {#if pinError}
              <div class="pin-error" data-testid="text-pin-error">
                <span class="error-icon">⚠️</span>
                {pinError}
              </div>
            {/if}

            <div class="pin-actions">
              <Button
                variant="secondary"
                size="lg"
                fullWidth={true}
                on:click={() => { showPinPrompt = false; transactionPin = ''; pinError = ''; }}
                data-testid="button-cancel-pin"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="lg"
                fullWidth={true}
                disabled={transactionPin.length !== 6}
                on:click={handlePinSubmit}
                data-testid="button-submit-pin"
              >
                Confirm
              </Button>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .send-screen {
    position: relative;
    padding: 24px;
    max-width: 480px;
    margin: 0 auto;
    min-height: 100vh;
    background: #0A0A0F;
    overflow: hidden;
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 24px;
    position: relative;
    z-index: 1;
  }

  .back-btn {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: none;
    color: var(--text-primary);
    font-size: 20px;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .back-btn:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .title {
    font-size: 24px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0;
  }

  .step-indicator {
    font-size: 14px;
    color: var(--text-secondary);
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
  }

  .coin-btn.active {
    background: linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(0, 128, 255, 0.2));
    border-color: var(--accent);
    color: var(--accent);
  }

  .input-section {
    margin-bottom: 16px;
  }

  .input-label {
    display: block;
    font-size: 14px;
    color: var(--text-secondary);
    margin-bottom: 12px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .input-field {
    width: 100%;
    padding: 16px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    color: var(--text-primary);
    font-size: 14px;
    font-family: var(--font-mono);
    transition: all 0.2s ease;
  }

  .input-field:focus {
    outline: none;
    border-color: var(--accent);
    background: rgba(255, 255, 255, 0.08);
  }

  .validation {
    margin-top: 12px;
  }

  .quick-actions {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin: 24px 0;
    position: relative;
    z-index: 1;
  }

  .action-btn {
    padding: 16px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .action-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.2);
  }

  .action-icon {
    font-size: 24px;
  }

  .action-label {
    font-size: 12px;
    color: var(--text-secondary);
  }

  .amount-section {
    position: relative;
    z-index: 1;
  }

  .amount-input-container {
    position: relative;
    margin-bottom: 12px;
  }

  .amount-input {
    width: 100%;
    padding: 24px 80px 24px 16px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    color: var(--text-primary);
    font-size: 32px;
    font-weight: 700;
    transition: all 0.2s ease;
  }

  .amount-input:focus {
    outline: none;
    border-color: var(--accent);
  }

  .currency {
    position: absolute;
    right: 16px;
    top: 50%;
    transform: translateY(-50%);
    font-size: 18px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .amount-usd {
    font-size: 16px;
    color: var(--text-secondary);
    text-align: center;
    margin-bottom: 16px;
  }

  .max-btn {
    position: absolute;
    top: 50px;
    right: 100px;
    padding: 6px 12px;
    background: var(--accent);
    border: none;
    border-radius: 8px;
    color: white;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .fee-section {
    position: relative;
    z-index: 1;
  }

  .fee-label {
    font-size: 14px;
    color: var(--text-secondary);
    margin-bottom: 12px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .fee-options {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    width: 100%;
    overflow: hidden;
  }

  .fee-option {
    padding: 10px 6px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    cursor: pointer;
    transition: all 0.2s ease;
    text-align: center;
    overflow: hidden;
    min-width: 0;
  }

  .fee-option:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  .fee-option.active {
    background: rgba(0, 240, 255, 0.1);
    border-color: var(--accent);
  }

  .fee-speed {
    font-size: 12px;
    color: var(--text-secondary);
    margin-bottom: 4px;
  }

  .fee-rate {
    font-size: 11px;
    color: rgba(255, 215, 0, 0.7);
    margin-bottom: 4px;
    font-weight: 500;
  }

  .fee-rate-with-controls {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    margin-bottom: 4px;
  }

  .fee-adjust {
    width: 22px;
    height: 22px;
    min-width: 22px;
    border-radius: 6px;
    background: rgba(255, 215, 0, 0.1);
    border: 1px solid rgba(255, 215, 0, 0.3);
    color: #FFD700;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    flex-shrink: 0;
  }

  .fee-adjust:hover {
    background: rgba(255, 215, 0, 0.2);
    border-color: #FFD700;
    transform: scale(1.1);
  }

  .fee-adjust:active {
    transform: scale(0.95);
  }

  .fee-rate-with-controls span {
    font-size: 10px;
    color: rgba(255, 215, 0, 0.9);
    font-weight: 600;
    min-width: 0;
    text-align: center;
    white-space: nowrap;
  }

  .fee-value {
    font-size: 10px;
    font-weight: 600;
    color: var(--text-primary);
    word-break: break-all;
  }

  .fee-note {
    font-size: 11px;
    color: var(--text-secondary);
    text-align: center;
    margin-top: 12px;
    opacity: 0.7;
  }

  .fee-option:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* ========================================
   * STEP 3: PREMIUM CONFIRMATION BREAKDOWN
   * ======================================== */

  .confirm-header {
    margin-bottom: 20px;
    position: relative;
    z-index: 1;
  }

  .confirm-title-section {
    text-align: center;
  }

  .confirm-title {
    font-size: 28px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 8px 0;
    letter-spacing: -0.5px;
  }

  .confirm-subtitle {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0;
    opacity: 0.7;
  }

  /* Amount Showcase - Hero Display */
  .amount-showcase {
    text-align: center;
    padding: 12px 0;
  }

  .amount-label {
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: var(--text-secondary);
    margin-bottom: 12px;
    opacity: 0.6;
  }

  .amount-crypto {
    font-size: 36px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 8px;
    font-family: var(--font-mono);
    letter-spacing: -1px;
  }

  .coin-badge {
    font-size: 20px;
    padding: 4px 12px;
    background: linear-gradient(135deg, rgba(0, 240, 255, 0.15), rgba(0, 128, 255, 0.15));
    border: 1px solid rgba(0, 240, 255, 0.3);
    border-radius: 8px;
    color: var(--accent);
    font-weight: 600;
    margin-left: 8px;
    vertical-align: middle;
  }

  .amount-usd-large {
    font-size: 24px;
    font-weight: 600;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.9), rgba(255, 165, 0, 0.9));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    margin-bottom: 12px;
  }

  .vwap-indicator {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--text-secondary);
    padding: 4px 12px;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.05);
  }

  .vwap-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #00ff88;
    animation: pulse-green 2s ease-in-out infinite;
  }

  @keyframes pulse-green {
    0%, 100% { opacity: 1; box-shadow: 0 0 4px #00ff88; }
    50% { opacity: 0.5; box-shadow: 0 0 8px #00ff88; }
  }

  /* Recipient Card */
  .recipient-card {
    padding: 8px 0;
  }

  .recipient-label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: var(--text-secondary);
    margin-bottom: 8px;
    opacity: 0.6;
  }

  .recipient-address {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--text-primary);
    word-break: break-all;
    line-height: 1.6;
    padding: 8px;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 8px;
  }

  /* Breakdown Section */
  .breakdown-section {
    padding: 4px 0;
  }

  .breakdown-title {
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 20px 0;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  }

  .breakdown-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 0;
    gap: 16px;
  }

  .breakdown-label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-secondary);
    flex-shrink: 0;
  }

  .label-icon {
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 6px;
    font-size: 14px;
    font-weight: 600;
  }

  .breakdown-value {
    text-align: right;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }

  .value-crypto {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    font-family: var(--font-mono);
  }

  .value-usd {
    font-size: 12px;
    color: rgba(255, 215, 0, 0.8);
    font-weight: 500;
  }

  /* Fee rows */
  .fee-row .label-icon {
    background: rgba(255, 128, 0, 0.1);
    color: rgba(255, 128, 0, 0.8);
    border: 1px solid rgba(255, 128, 0, 0.2);
  }

  .fee-crypto {
    color: rgba(255, 128, 0, 0.9);
  }

  .fee-usd {
    color: rgba(255, 128, 0, 0.7);
  }

  /* Recipient row */
  .recipient-row .label-icon {
    background: rgba(0, 255, 136, 0.1);
    color: rgba(0, 255, 136, 0.8);
    border: 1px solid rgba(0, 255, 136, 0.2);
  }

  /* Premium row */
  .premium-row {
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.05), rgba(255, 165, 0, 0.05));
    border-radius: 12px;
    padding: 12px 16px;
    margin: -4px;
  }

  .premium-icon {
    color: rgba(255, 215, 0, 0.9);
  }

  .premium-text {
    color: rgba(255, 215, 0, 0.9);
  }

  .premium-badge-inline {
    font-size: 11px;
    padding: 3px 8px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.2), rgba(255, 165, 0, 0.2));
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 6px;
    color: rgba(255, 215, 0, 1);
    font-weight: 600;
  }

  .premium-upsell {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px;
    margin-top: 8px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.08), rgba(255, 165, 0, 0.08));
    border: 1px solid rgba(255, 215, 0, 0.15);
    border-radius: 10px;
    font-size: 11px;
    color: rgba(255, 215, 0, 0.9);
    text-align: center;
  }

  .premium-upsell :global(svg) {
    flex-shrink: 0;
  }

  /* Dividers */
  .breakdown-divider {
    height: 1px;
    background: rgba(255, 255, 255, 0.05);
    margin: 4px 0;
  }

  .breakdown-divider-thick {
    height: 2px;
    background: linear-gradient(90deg, 
      transparent, 
      rgba(0, 240, 255, 0.3) 20%, 
      rgba(0, 240, 255, 0.3) 80%, 
      transparent
    );
    margin: 16px 0;
  }

  /* Total Row */
  .total-row {
    padding: 16px 0 8px 0;
  }

  .total-label {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .total-icon {
    background: linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(0, 128, 255, 0.2));
    color: var(--accent);
    border: 1px solid rgba(0, 240, 255, 0.3);
    font-size: 16px;
  }

  .total-value {
    gap: 4px;
  }

  .total-crypto {
    font-size: 18px;
    font-weight: 700;
    color: var(--accent);
    text-shadow: 0 0 12px rgba(0, 240, 255, 0.3);
  }

  .total-usd {
    font-size: 14px;
    color: rgba(255, 215, 0, 1);
    font-weight: 600;
  }

  /* OLD CONFIRM STYLES (kept for compatibility) */
  .confirm-section {
  }

  .confirm-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 16px 0;
  }

  .confirm-label {
    font-size: 14px;
    color: var(--text-secondary);
  }

  .confirm-value {
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    text-align: right;
  }

  .confirm-value.monospace {
    font-family: var(--font-mono);
    font-size: 13px;
  }
  
  .recipient-amount {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  
  .recipient-note {
    font-size: 11px;
    color: #00ff88;
    margin-top: 4px;
    font-weight: 500;
  }
  
  .fee-note-inline {
    font-size: 10px;
    color: var(--text-secondary);
    margin-top: 2px;
    font-weight: 400;
    opacity: 0.7;
  }
  
  .total-row {
    border-top: 2px solid rgba(0, 240, 255, 0.2);
    padding-top: 20px !important;
    margin-top: 8px;
  }
  
  .total-label {
    font-size: 15px;
    font-weight: 700;
    color: var(--accent);
  }
  
  .total-value {
    font-size: 18px;
    font-weight: 700;
    color: var(--accent);
  }

  .confirm-usd {
    font-size: 12px;
    color: var(--text-secondary);
    font-weight: 400;
    margin-top: 4px;
  }

  .confirm-divider {
    height: 1px;
    background: rgba(255, 255, 255, 0.1);
  }

  .warning {
    display: flex;
    gap: 12px;
    align-items: flex-start;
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

  /* ========== PREMIUM FEE BREAKDOWN ========== */
  .premium-fee-section {
    padding: 16px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.15) 0%, rgba(255, 165, 0, 0.1) 100%);
    border: 2px solid rgba(255, 215, 0, 0.3);
    border-radius: 16px;
    margin-bottom: 16px;
  }

  .premium-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    background: rgba(255, 215, 0, 0.2);
    border: 1px solid rgba(255, 215, 0, 0.4);
    border-radius: 12px;
    color: #FFD700;
    font-size: 13px;
    font-weight: 700;
    margin-bottom: 16px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .premium-highlight {
    color: #FFD700 !important;
    font-weight: 700 !important;
    text-shadow: 0 0 10px rgba(255, 215, 0, 0.3);
  }

  /* ========== FREE USER FEE BREAKDOWN ========== */
  .fee-breakdown-section {
    padding: 16px;
    background: rgba(255, 165, 0, 0.05);
    border: 1px solid rgba(255, 165, 0, 0.2);
    border-radius: 16px;
    margin-bottom: 16px;
  }

  .fee-row {
    padding-top: 12px;
    margin-top: 12px;
    border-top: 1px dashed rgba(255, 165, 0, 0.2);
  }

  .fee-breakdown-section .confirm-value.fee-value {
    color: rgba(255, 165, 0, 0.9) !important;
    font-weight: 600 !important;
  }

  .fee-breakdown-section .fee-note {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px dashed rgba(255, 165, 0, 0.2);
  }

  .fee-note-text {
    font-size: 12px;
    color: rgba(255, 165, 0, 0.8);
    line-height: 1.5;
    text-align: center;
  }

  .fee-note-text strong {
    color: #FFD700;
    font-weight: 700;
  }

  /* ========================================
   * QR SCANNER MODAL
   * ======================================== */

  :global(.android-skin) .qr-scanner-modal {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    background: rgba(5, 5, 8, 0.95) !important;
  }

  :global(.android-skin) .pin-modal-overlay {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    background: rgba(5, 5, 8, 0.95) !important;
  }

  .qr-scanner-modal {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.95);
    backdrop-filter: blur(10px);
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    animation: fadeIn 0.2s ease-out;
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  .qr-scanner-container {
    width: 100%;
    max-width: 500px;
    background: linear-gradient(135deg, rgba(10, 10, 15, 0.98), rgba(20, 20, 30, 0.98));
    border: 1px solid rgba(0, 240, 255, 0.2);
    border-radius: 24px;
    overflow: hidden;
    box-shadow: 
      0 20px 60px rgba(0, 0, 0, 0.5),
      0 0 40px rgba(0, 240, 255, 0.1);
    animation: slideUp 0.3s ease-out;
  }

  @keyframes slideUp {
    from { 
      opacity: 0;
      transform: translateY(20px);
    }
    to { 
      opacity: 1;
      transform: translateY(0);
    }
  }

  .qr-scanner-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20px 24px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    background: rgba(0, 240, 255, 0.03);
  }

  .qr-scanner-title {
    font-size: 20px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0;
  }

  .qr-close-btn {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: var(--text-primary);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .qr-close-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    border-color: rgba(255, 255, 255, 0.2);
  }

  .qr-scanner-content {
    padding: 24px;
  }

  .qr-reader {
    width: 100%;
    border-radius: 16px;
    overflow: hidden;
    border: 2px solid rgba(0, 240, 255, 0.3);
    box-shadow: 0 0 30px rgba(0, 240, 255, 0.2);
  }

  .qr-reader :global(video) {
    width: 100%;
    height: auto;
    display: block;
  }

  .qr-hint {
    text-align: center;
    margin-top: 16px;
    font-size: 14px;
    color: var(--text-secondary);
    animation: pulse-text 2s ease-in-out infinite;
  }

  @keyframes pulse-text {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }

  .qr-error {
    text-align: center;
    padding: 40px 20px;
  }

  .qr-error p {
    font-size: 14px;
    color: var(--text-secondary);
    margin-bottom: 20px;
  }

  /* 🔐 PIN Verification Modal */
  .pin-modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.95);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    z-index: 2000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    animation: fadeIn 0.2s ease-out;
  }

  .pin-modal-container {
    background: linear-gradient(135deg, rgba(10, 14, 26, 0.95), rgba(20, 24, 36, 0.95));
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 24px;
    padding: 32px;
    max-width: 400px;
    width: 100%;
    box-shadow: 
      0 0 40px rgba(255, 215, 0, 0.1),
      0 20px 60px rgba(0, 0, 0, 0.5);
  }

  .pin-modal-header {
    text-align: center;
    margin-bottom: 24px;
  }

  .pin-modal-title {
    font-size: 24px;
    font-weight: 700;
    color: var(--text-primary);
    margin-bottom: 12px;
  }

  .security-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    background: rgba(255, 215, 0, 0.1);
    border: 1px solid rgba(255, 215, 0, 0.3);
    border-radius: 12px;
  }

  .security-icon {
    font-size: 16px;
  }

  .security-text {
    font-size: 13px;
    font-weight: 600;
    color: #FFD700;
  }

  .pin-modal-content {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .pin-instruction {
    text-align: center;
    font-size: 14px;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .send-bio-view {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    padding: 8px 0 4px;
  }

  .send-bio-icon-btn {
    width: 96px;
    height: 96px;
    border-radius: 50%;
    background: rgba(0, 240, 255, 0.06);
    border: 2px solid rgba(0, 240, 255, 0.25);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    box-shadow: 0 0 32px rgba(0, 240, 255, 0.08);
  }

  .send-bio-icon-btn:hover:not(:disabled) {
    background: rgba(0, 240, 255, 0.12);
    border-color: rgba(0, 240, 255, 0.5);
    transform: scale(1.04);
  }

  .send-bio-icon-btn.pulsing {
    animation: send-bio-pulse 1.4s ease-in-out infinite;
  }

  @keyframes send-bio-pulse {
    0%, 100% { box-shadow: 0 0 32px rgba(0, 240, 255, 0.1); transform: scale(1); }
    50% { box-shadow: 0 0 56px rgba(0, 240, 255, 0.35); transform: scale(1.06); }
  }

  .send-bio-status {
    font-size: 14px;
    color: var(--text-secondary);
    text-align: center;
    margin: 0;
  }

  .send-use-pin-link {
    background: none;
    border: none;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: var(--accent, #00f0ff);
    padding: 6px 12px;
    text-decoration: underline;
    text-underline-offset: 3px;
    transition: opacity 0.2s;
  }

  .send-use-pin-link:hover {
    opacity: 0.75;
  }

  .pin-input {
    width: 100%;
    height: 64px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid rgba(255, 215, 0, 0.3);
    border-radius: 16px;
    padding: 0 24px;
    font-size: 32px;
    font-weight: 700;
    letter-spacing: 8px;
    text-align: center;
    color: var(--text-primary);
    transition: all 0.3s ease;
  }

  .pin-input:focus {
    outline: none;
    border-color: #FFD700;
    box-shadow: 0 0 20px rgba(255, 215, 0, 0.2);
  }

  .pin-input::placeholder {
    color: rgba(255, 255, 255, 0.2);
    letter-spacing: 12px;
  }

  .pin-error {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 16px;
    background: rgba(255, 59, 48, 0.1);
    border: 1px solid rgba(255, 59, 48, 0.3);
    border-radius: 12px;
    color: #FF3B30;
    font-size: 14px;
    animation: shake 0.3s ease;
  }

  .error-icon {
    font-size: 16px;
  }

  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    25% { transform: translateX(-8px); }
    75% { transform: translateX(8px); }
  }

  .pin-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-top: 8px;
  }

  /* UTXO Status Indicator */
  .utxo-status {
    padding: 12px 16px;
    margin-bottom: 16px;
    border-radius: 12px;
    font-size: 13px;
    position: relative;
    z-index: 1;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .utxo-status.loading {
    background: rgba(255, 193, 7, 0.1);
    border: 1px solid rgba(255, 193, 7, 0.3);
    color: #ffc107;
  }

  .utxo-status.warning {
    background: rgba(255, 87, 34, 0.1);
    border: 1px solid rgba(255, 87, 34, 0.3);
    color: #ff5722;
  }

  .utxo-status.success {
    background: rgba(76, 175, 80, 0.1);
    border: 1px solid rgba(76, 175, 80, 0.3);
    color: #4caf50;
  }

  .utxo-status-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    gap: 12px;
  }

  .lightning-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    background: linear-gradient(135deg, rgba(255, 215, 0, 0.2), rgba(255, 193, 7, 0.15));
    border: 1px solid rgba(255, 215, 0, 0.4);
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.5px;
    color: #FFD700;
    text-shadow: 0 0 8px rgba(255, 215, 0, 0.5);
    white-space: nowrap;
    animation: lightning-pulse 2s ease-in-out infinite;
  }

  @keyframes lightning-pulse {
    0%, 100% {
      opacity: 1;
      box-shadow: 0 0 8px rgba(255, 215, 0, 0.3);
    }
    50% {
      opacity: 0.85;
      box-shadow: 0 0 12px rgba(255, 215, 0, 0.5);
    }
  }

  .utxo-spinner {
    width: 16px;
    height: 16px;
    border: 2px solid rgba(255, 193, 7, 0.3);
    border-top-color: #ffc107;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (max-width: 380px) {
    .send-screen {
      padding: 16px;
    }

    .amount-crypto {
      font-size: 28px;
    }

    .amount-input {
      font-size: 24px;
    }
  }
</style>
