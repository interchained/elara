// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import * as bitcoin from "bitcoinjs-lib";
import * as bip39 from "bip39";
import BIP32Factory from "bip32";
import * as ecc from "tiny-secp256k1";
import { ECPairFactory } from "../../../webpack/ecpair-wrapper.mjs";
import { bech32 } from "bech32";

// 🔌 Mobile ElectrumX client
import { ElectrumConnectionManager } from "../directElectrumClient";
import { calculateFee } from "../../utils/fees";
import { GOVERNANCE_WALLETS } from "../../utils/constants";

// Pure ESM - Vite alias points to webpack/tiny-secp256k1-js.js
const bip32 = BIP32Factory(ecc);
const ECPair = ECPairFactory(ecc);

/**
 * 🔑 WalletUtxo - UTXO with derivation path for multi-key signing
 */
interface WalletUtxo {
  txid: string;
  vout: number;
  value: number;
  address: string;
  path: string; // full derivation path (e.g. m/84'/0'/0'/0/0)
}

/**
 * 🧹 Normalize mnemonic - handle whitespace, case, extra spaces
 */
function normalizeMnemonic(mnemonic: string): string {
  return mnemonic.trim().toLowerCase().split(/\s+/).filter(w => w).join(" ");
}

/**
 * 🏦 UTXO Selection Helper - Select enough UTXOs to cover amount + fee
 * Sorts largest-first to minimize input count (like BlueWallet/Electrum)
 */
function selectUtxosForTarget(
  utxos: Array<{ tx_hash: string; tx_pos: number; value: number }>,
  amountSats: number,
  feeRate: number,
) {
  // Sort largest-first to reduce input count
  const sorted = [...utxos].sort((a, b) => b.value - a.value);

  const selected: typeof utxos = [];
  let total = 0;

  for (const u of sorted) {
    selected.push(u);
    total += u.value;

    const inputCount = selected.length;

    // Assume up to 2 outputs (recipient + change).
    // We'll refine change later, this just gives us a safe fee estimate.
    const outputCount = 2;
    const estimatedVbytes = 10 + inputCount * 68 + outputCount * 31;
    const fee = Math.ceil(estimatedVbytes * feeRate);

    if (total >= amountSats + fee) {
      return { selected, total, feeEstimate: fee };
    }
  }

  throw new Error(
    `Insufficient funds: cannot reach amount + fee with available UTXOs (have ${total} sats, need ${amountSats} + fee)`
  );
}

export interface BTCWalletKeys {
  mnemonic: string;
  address: string;
  publicKey: string;
  privateKey: string;
  wif?: string; // WIF format private key (for imports)
  watchOnly?: boolean; // True if this is a watch-only wallet
  changeAddressIndex?: number; // Track change address derivation
}

export interface BTCAddress {
  address: string;
  publicKey: string;
  privateKey: string;
  path: string;
}

export class BTCCrypto {
  // Multi-path support for BlueWallet compatibility
  private static readonly ACCOUNT_BIP44_LEGACY = "m/44'/0'/0'"; // Legacy P2PKH (1...)
  private static readonly ACCOUNT_BIP49_WRAPPED = "m/49'/0'/0'"; // Wrapped SegWit P2SH (3...)
  private static readonly ACCOUNT_BIP84_NATIVE = "m/84'/0'/0'"; // Native SegWit P2WPKH (bc1q...)
  private static readonly ACCOUNT_P2PKH = "m/0'"; // Alternative P2PKH path (Blue Wallet)
  
  // Default paths (BIP84 Native SegWit for new wallets)
  private static readonly ACCOUNT_BIP84_BTC = "m/84'/0'/0'"; // Account level (for multi-key HD)
  private static readonly RECEIVE_PATH = "m/84'/0'/0'/0"; // Receive addresses
  private static readonly CHANGE_PATH = "m/84'/0'/0'/1"; // Change addresses

  static generateWallet(): BTCWalletKeys {
    const mnemonic = bip39.generateMnemonic();
    return this.walletFromMnemonic(mnemonic);
  }

  static walletFromMnemonic(
    mnemonic: string,
    addressIndex: number = 0,
    customAccountPath?: string  // Optional custom derivation path (BIP44/49/84)
  ): BTCWalletKeys {
    const normalized = normalizeMnemonic(mnemonic);
    
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);

    // Use custom path if provided, otherwise default to BIP84
    const accountPath = customAccountPath || this.ACCOUNT_BIP84_BTC;
    const path = `${accountPath}/0/${addressIndex}`;  // branch 0 (receive) + index
    const child = root.derivePath(path);

    if (!child.privateKey) {
      throw new Error("Failed to derive private key");
    }

    // Detect BIP standard from path to use correct address type
    const isBIP44 = accountPath.startsWith("m/44'");
    const isBIP49 = accountPath.startsWith("m/49'");

    let address: string | undefined;

    if (isBIP44) {
      // Legacy P2PKH (addresses start with "1")
      address = bitcoin.payments.p2pkh({
        pubkey: child.publicKey,
        network: bitcoin.networks.bitcoin,
      }).address;
    } else if (isBIP49) {
      // Wrapped SegWit P2SH (addresses start with "3")
      const p2wpkh = bitcoin.payments.p2wpkh({
        pubkey: child.publicKey,
        network: bitcoin.networks.bitcoin,
      });
      address = bitcoin.payments.p2sh({
        redeem: p2wpkh,
        network: bitcoin.networks.bitcoin,
      }).address;
    } else {
      // Native SegWit P2WPKH (addresses start with "bc1q")
      address = bitcoin.payments.p2wpkh({
        pubkey: child.publicKey,
        network: bitcoin.networks.bitcoin,
      }).address;
    }

    if (!address) {
      throw new Error("Failed to generate address");
    }

    const keyPair = ECPair.fromPrivateKey(child.privateKey);

    return {
      mnemonic,
      address,
      publicKey: child.publicKey.toString("hex"),
      privateKey: child.privateKey.toString("hex"),
      wif: keyPair.toWIF(),
      changeAddressIndex: 0,
    };
  }

  /**
   * Generate a new change address from HD wallet
   * Returns a fresh address for each transaction to improve privacy
   */
  static deriveChangeAddress(
    mnemonic: string,
    changeIndex: number,
    customAccountPath?: string  // Optional custom derivation path (BIP44/49/84)
  ): BTCAddress {
    const normalized = normalizeMnemonic(mnemonic);
    
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);
    
    // Use custom path if provided, otherwise default to BIP84 change path
    const accountPath = customAccountPath || this.ACCOUNT_BIP84_BTC;
    const path = `${accountPath}/1/${changeIndex}`;  // branch 1 (change) + index
    const child = root.derivePath(path);

    if (!child.privateKey) {
      throw new Error("Failed to derive change address");
    }

    // Detect BIP standard from path to use correct address type
    const isBIP44 = accountPath.startsWith("m/44'");
    const isBIP49 = accountPath.startsWith("m/49'");

    let address: string | undefined;

    if (isBIP44) {
      // Legacy P2PKH (addresses start with "1")
      address = bitcoin.payments.p2pkh({
        pubkey: child.publicKey,
        network: bitcoin.networks.bitcoin,
      }).address;
    } else if (isBIP49) {
      // Wrapped SegWit P2SH (addresses start with "3")
      const p2wpkh = bitcoin.payments.p2wpkh({
        pubkey: child.publicKey,
        network: bitcoin.networks.bitcoin,
      });
      address = bitcoin.payments.p2sh({
        redeem: p2wpkh,
        network: bitcoin.networks.bitcoin,
      }).address;
    } else {
      // Native SegWit P2WPKH (addresses start with "bc1q")
      address = bitcoin.payments.p2wpkh({
        pubkey: child.publicKey,
        network: bitcoin.networks.bitcoin,
      }).address;
    }

    if (!address) {
      throw new Error("Failed to generate change address");
    }

    return {
      address,
      publicKey: child.publicKey.toString("hex"),
      privateKey: child.privateKey.toString("hex"),
      path,
    };
  }

  static validateAddress(address: string): boolean {
    try {
      if (!address || typeof address !== "string") return false;
      bitcoin.address.toOutputScript(address, bitcoin.networks.bitcoin);
      return true;
    } catch (error) {
      console.error("BTC address validation error:", error);
      return false;
    }
  }

  /**
   * Import wallet from WIF (Wallet Import Format) private key
   * @param wif - WIF private key string
   * @returns Wallet keys (without mnemonic)
   */
  static importFromWIF(wif: string): BTCWalletKeys {
    try {
      const keyPair = ECPair.fromWIF(wif, bitcoin.networks.bitcoin);

      if (!keyPair.privateKey) {
        throw new Error("Invalid WIF key - no private key");
      }

      const { address } = bitcoin.payments.p2wpkh({
        pubkey: keyPair.publicKey,
        network: bitcoin.networks.bitcoin,
      });

      if (!address) {
        throw new Error("Failed to generate address from WIF");
      }

      return {
        mnemonic: "", // No mnemonic for WIF imports
        address,
        publicKey: keyPair.publicKey.toString("hex"),
        privateKey: keyPair.privateKey.toString("hex"),
        wif,
      };
    } catch (error) {
      throw new Error(
        `Invalid WIF private key: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      );
    }
  }

  /**
   * Build and sign BTC transaction using low-level Transaction API (no PSBT/bip174)
   * @param to - Recipient address
   * @param amountSats - Amount in satoshis
   * @param privateKeyHex - Private key for signing
   * @param utxos - Available UTXOs with {txid, vout, value}
   * @param changeAddress - Address to send change to
   * @param feeRate - Fee rate in sat/vB
   * @returns Signed transaction hex
   */
  static buildAndSignTransaction(
    to: string,
    amountSats: number,
    privateKeyHex: string,
    utxos: Array<{ txid: string; vout: number; value: number }>,
    changeAddress: string,
    feeRate: number = 1,
  ): string {
    if (!utxos || utxos.length === 0) {
      throw new Error("No UTXOs provided to build transaction");
    }

    const keyPair = ECPair.fromPrivateKey(Buffer.from(privateKeyHex, "hex"));
    const tx = new bitcoin.Transaction();

    // Add inputs
    let totalInput = 0;
    utxos.forEach((utxo) => {
      const txHash = Buffer.from(utxo.txid, "hex").reverse();
      tx.addInput(txHash, utxo.vout);
      totalInput += utxo.value;
    });

    // Estimate transaction size (bytes) — DYNAMIC output count
    // SegWit P2WPKH: ~68 vbytes per input, ~31 vbytes per output
    const inputCount = utxos.length;
    
    // First, estimate fee assuming NO change output
    let estimatedSize = 10 + inputCount * 68 + 1 * 31; // 1 output (recipient only)
    let fee = Math.ceil(estimatedSize * feeRate);
    let change = totalInput - amountSats - fee;

    // If change is above dust (546 sats), we'll have 2 outputs
    if (change > 546) {
      estimatedSize = 10 + inputCount * 68 + 2 * 31; // 2 outputs (recipient + change)
      fee = Math.ceil(estimatedSize * feeRate);
      change = totalInput - amountSats - fee;
    }

    if (change < 0) {
      throw new Error(
        `Insufficient funds: total=${totalInput} sats, needed=${amountSats + fee} sats (${amountSats} amount + ${fee} fee)`,
      );
    }

    // Add recipient output (expects number)
    const recipientOutput = bitcoin.payments.p2wpkh({
      address: to,
      network: bitcoin.networks.bitcoin,
    });
    if (!recipientOutput.output) {
      throw new Error("Failed to build recipient output script");
    }
    tx.addOutput(recipientOutput.output, amountSats);

    // Add change output if above dust limit (546 sats)
    if (change > 546) {
      const changeOutput = bitcoin.payments.p2wpkh({
        address: changeAddress,
        network: bitcoin.networks.bitcoin,
      });
      if (!changeOutput.output) {
        throw new Error("Failed to build change output script");
      }
      tx.addOutput(changeOutput.output, change);
    } else if (change > 0) {
      console.log('🔷 [BTC] Change too small for output (dust), adding to fee:', change, 'sats');
    }

    // Sign each input manually (no PSBT!)
    utxos.forEach((utxo, idx) => {
      const p2wpkh = bitcoin.payments.p2wpkh({
        pubkey: keyPair.publicKey,
        network: bitcoin.networks.bitcoin,
      });

      if (!p2wpkh.output) {
        throw new Error("Failed to build P2WPKH script for signing");
      }

      const sighash = tx.hashForWitnessV0(
        idx,
        p2wpkh.output,
        utxo.value, // number, not bigint
        bitcoin.Transaction.SIGHASH_ALL,
      );

      const signature = keyPair.sign(sighash);
      const sigEncoded = bitcoin.script.signature.encode(
        signature,
        bitcoin.Transaction.SIGHASH_ALL,
      );

      tx.setWitness(idx, [sigEncoded, keyPair.publicKey]);
    });

    return tx.toHex();
  }

  /**
   * Derive next unused HD change address for privacy
   * Scans from current changeIndex until finding an unused address via ElectrumX
   * @param mnemonic - BIP39 mnemonic phrase
   * @param startIndex - Starting change address index (from WalletData)
   * @param accountPath - Optional custom account path (default: m/84'/0'/0' for BTC)
   * @returns { address, index } - Unused change address and its index
   */
  static async deriveNextUnusedChangeAddress(
    mnemonic: string,
    startIndex: number = 0,
    accountPath?: string
  ): Promise<{ address: string; index: number }> {
    const seed = bip39.mnemonicToSeedSync(mnemonic);
    const root = bip32.fromSeed(seed);
    const client = await ElectrumConnectionManager.getInstance().getClient('BTC');

    // Use BIP84 change path (m/84'/0'/0'/1/i) or custom account + /1/i
    const baseAccountPath = accountPath || "m/84'/0'/0'";

    // Scan from startIndex to find first unused change address (max 10 gap)
    for (let i = startIndex; i < startIndex + 10; i++) {
      const changePath = `${baseAccountPath}/1/${i}`; // /1/ = change branch (BIP44/84 standard)
      const child = root.derivePath(changePath);

      if (!child.privateKey) continue;

      const { address } = bitcoin.payments.p2wpkh({
        pubkey: child.publicKey,
        network: bitcoin.networks.bitcoin,
      });

      if (!address) continue;

      // Check if address has been used (has transaction history)
      try {
        const history = await client.getHistory(address);
        if (history.length === 0) {
          // Unused address found!
          console.log(`🔑 [BTC] Derived unused change address: ${address} (index ${i})`);
          return { address, index: i };
        }
      } catch (error) {
        console.warn(`⚠️ [BTC] Failed to check change address ${i}:`, error);
      }
    }

    // Fallback: use startIndex if all checks failed
    const fallbackPath = `${baseAccountPath}/1/${startIndex}`;
    const child = root.derivePath(fallbackPath);
    if (!child.privateKey) throw new Error("Failed to derive change address");

    const { address } = bitcoin.payments.p2wpkh({
      pubkey: child.publicKey,
      network: bitcoin.networks.bitcoin,
    });

    if (!address) throw new Error("Failed to generate change address");

    console.log(`⚠️ [BTC] Using fallback change address: ${address} (index ${startIndex})`);
    return { address, index: startIndex };
  }

  /**
   * 🔍 Discover all wallet UTXOs across external + change address branches
   * Scans BlueWallet standard (20 receive + 20 change = 40 addresses) to find all spendable coins
   */
  static async discoverWalletUtxos(
    mnemonic: string,
    accountPath?: string
  ): Promise<WalletUtxo[]> {
    const normalized = normalizeMnemonic(mnemonic);
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);
    const baseAccountPath = accountPath || this.ACCOUNT_BIP84_BTC;

    const client = await ElectrumConnectionManager.getInstance().getClient("BTC");
    const allUtxos: WalletUtxo[] = [];

    // ⚡ OPTIMIZATION #2: Memoized derivations (2x faster)
    const deriveCache = new Map<string, { address: string; path: string } | null>();
    
    // Detect BIP standard from path to use correct address type
    const isBIP44 = baseAccountPath.startsWith("m/44'");
    const isBIP49 = baseAccountPath.startsWith("m/49'");
    const isBIP84 = baseAccountPath.startsWith("m/84'");
    
    const deriveAddress = (branch: number, index: number) => {
      const cacheKey = `${branch}-${index}`;
      
      if (deriveCache.has(cacheKey)) {
        return deriveCache.get(cacheKey);
      }

      const path = `${baseAccountPath}/${branch}/${index}`;
      const child = root.derivePath(path);
      if (!child.privateKey) {
        deriveCache.set(cacheKey, null);
        return null;
      }

      let address: string | undefined;

      // Generate address based on BIP standard
      if (isBIP44) {
        // Legacy P2PKH (addresses start with "1")
        address = bitcoin.payments.p2pkh({
          pubkey: child.publicKey,
          network: bitcoin.networks.bitcoin,
        }).address;
      } else if (isBIP49) {
        // Wrapped SegWit P2SH (addresses start with "3")
        const p2wpkh = bitcoin.payments.p2wpkh({
          pubkey: child.publicKey,
          network: bitcoin.networks.bitcoin,
        });
        address = bitcoin.payments.p2sh({
          redeem: p2wpkh,
          network: bitcoin.networks.bitcoin,
        }).address;
      } else {
        // Native SegWit P2WPKH (addresses start with "bc1q")
        address = bitcoin.payments.p2wpkh({
          pubkey: child.publicKey,
          network: bitcoin.networks.bitcoin,
        }).address;
      }
      
      if (!address) {
        deriveCache.set(cacheKey, null);
        return null;
      }

      const result = { address, path };
      deriveCache.set(cacheKey, result);
      return result;
    };

    // ⚡ OPTIMIZATION #1: Parallelized UTXO scanning (5-10x faster)
    // Scan external (0) and change (1) branches
    for (const branch of [0, 1]) {
      const GAP_LIMIT = 20; // BlueWallet standard (20+20 full compatibility)
      const branchName = branch === 0 ? 'receive' : 'change';

      console.log(`🔍 [BTC] Scanning ${branchName} branch (${GAP_LIMIT} addresses) in parallel...`);

      // Build all requests in parallel (20 addresses for full BlueWallet compatibility)
      const requests: Promise<{ derived: { address: string; path: string }; utxos: any[] }>[] = [];
      
      for (let i = 0; i < GAP_LIMIT; i++) {
        const derived = deriveAddress(branch, i);
        if (!derived) continue;

        // Add promise to batch (don't await yet!)
        requests.push(
          client.listUnspent(derived.address)
            .then(utxos => ({ derived, utxos }))
            .catch(error => {
              console.warn(`⚠️ [BTC] Failed to check address ${derived.path}:`, error);
              return { derived, utxos: [] };
            })
        );
      }

      // ⚡ Execute all requests in parallel
      const results = await Promise.all(requests);

      // Process results
      for (const { derived, utxos } of results) {
        if (utxos.length > 0) {
          for (const u of utxos) {
            allUtxos.push({
              txid: u.tx_hash,
              vout: u.tx_pos,
              value: u.value,
              address: derived.address,
              path: derived.path,
            });
          }
        }
      }
    }

    console.log(`🔍 [BTC] Discovered ${allUtxos.length} UTXOs across wallet`);
    return allUtxos;
  }

  /**
   * 🔍 AUTO-DETECT derivation path for imported wallet
   * Scans BIP44, BIP49, BIP84 paths to find which one the wallet uses
   * Uses 20+20 gap limit (BlueWallet standard) for full compatibility
   * 
   * @param mnemonic - Wallet seed phrase
   * @returns Detected path with UTXOs, or null if all empty
   */
  static async autoDetectDerivationPath(
    mnemonic: string
  ): Promise<{ path: string; addressType: string; utxoCount: number } | null> {
    const normalized = normalizeMnemonic(mnemonic);
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const pathsToCheck = [
      { path: this.ACCOUNT_BIP84_NATIVE, name: "BIP84 Native SegWit (bc1q...)" },
      { path: this.ACCOUNT_BIP49_WRAPPED, name: "BIP49 Wrapped SegWit (3...)" },
      { path: this.ACCOUNT_BIP44_LEGACY, name: "BIP44 Legacy (1...)" },
      { path: this.ACCOUNT_P2PKH, name: "P2PKH (m/0')" },
    ];

    console.log("🔍 [BTC] Auto-detecting derivation path...");

    for (const { path, name } of pathsToCheck) {
      console.log(`🔍 [BTC] Checking ${name}...`);
      
      try {
        const utxos = await this.discoverWalletUtxos(mnemonic, path);
        
        if (utxos.length > 0) {
          console.log(`✅ [BTC] Found ${utxos.length} UTXOs on ${name}`);
          return { path, addressType: name, utxoCount: utxos.length };
        }
      } catch (error) {
        console.warn(`⚠️ [BTC] Failed to check ${name}:`, error);
      }
    }

    console.log("⚠️ [BTC] No UTXOs found on any standard path");
    return null;
  }

  /**
   * Scan ALL derivation paths and return results for each
   * (Used for user selection UI)
   */
  static async scanAllDerivationPaths(
    mnemonic: string
  ): Promise<Array<{ path: string; name: string; utxoCount: number; address: string }>> {
    const normalized = normalizeMnemonic(mnemonic);
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const pathsToCheck = [
      { path: this.ACCOUNT_BIP84_NATIVE, name: "BIP84" },
      { path: this.ACCOUNT_BIP49_WRAPPED, name: "BIP49" },
      { path: this.ACCOUNT_BIP44_LEGACY, name: "BIP44" },
      { path: this.ACCOUNT_P2PKH, name: "P2PKH" },
    ];

    console.log("🔍 [BTC] Scanning all derivation paths...");

    const results = await Promise.all(
      pathsToCheck.map(async ({ path, name }) => {
        try {
          const wallet = this.walletFromMnemonic(mnemonic, 0, path);
          const utxos = await this.discoverWalletUtxos(mnemonic, path);
          
          console.log(`✓ [BTC] ${name} (${path}): ${utxos.length} UTXOs at ${wallet.address}`);
          
          return {
            path,
            name,
            utxoCount: utxos.length,
            address: wallet.address
          };
        } catch (error) {
          console.warn(`⚠️ [BTC] Failed to check ${name}:`, error);
          return { path, name, utxoCount: 0, address: '' };
        }
      })
    );

    return results;
  }

  /**
   * 🏦 Select wallet UTXOs to cover target (largest-first)
   * Each UTXO preserves its derivation path for multi-key signing
   */
  static selectWalletUtxosForTarget(
    utxos: WalletUtxo[],
    amountSats: number,
    feeRate: number,
  ) {
    const sorted = [...utxos].sort((a, b) => b.value - a.value);
    const selected: WalletUtxo[] = [];
    let total = 0;

    for (const u of sorted) {
      selected.push(u);
      total += u.value;

      const inputCount = selected.length;
      const outputCount = 2; // recipient + change
      const estimatedVbytes = 10 + inputCount * 68 + outputCount * 31;
      const fee = Math.ceil(estimatedVbytes * feeRate);

      if (total >= amountSats + fee) {
        return { selected, total, feeEstimate: fee };
      }
    }

    throw new Error(
      `Insufficient funds: cannot reach amount + fee with available UTXOs (have ${total} sats, need ${amountSats} + fee)`
    );
  }

  /**
   * 🚀 BTC PSBT builder - Supports BOTH WIF and Multi-key HD wallets
   * 
   * WIF MODE (single key):
   *   - Requires: from, privateKeyHex
   *   - Fetches UTXOs from single address only
   *   - Signs all inputs with same private key
   * 
   * MULTI-KEY HD MODE (mnemonic):
   *   - Requires: mnemonic
   *   - Scans wallet across external + change branches
   *   - Signs each input with its specific derived key
   *   - PRIVACY: Uses HD change addresses
   */
  static async sendTransaction(
    to: string,
    amountBTC: number,
    mnemonicOrPrivateKey: string,  // Mnemonic (24 words) OR privateKeyHex (64 chars)
    feeRate: number = 2,           // sat/vbyte
    changeIndex?: number,          // Current change index (HD wallets only)
    derivationPath?: string,       // Optional custom derivation path (HD wallets only)
    from?: string,                 // From address (WIF mode only)
    cachedUtxos?: WalletUtxo[]     // ⚡ PRE-FETCHED UTXOs (skip discovery for millisecond broadcast)
  ): Promise<string> {
    // Detect wallet type: Mnemonic (12-24 words) vs WIF/PrivateKey (64 hex chars)
    const isHDWallet = mnemonicOrPrivateKey.split(' ').length >= 12;
    
    console.log('🔷 [BTC] sendTransaction START -', isHDWallet ? 'MULTI-KEY HD' : 'WIF/Single-Key');
    console.log('🔷 [BTC] To:', to);
    console.log('🔷 [BTC] Amount:', amountBTC, 'BTC');
    console.log('🔷 [BTC] Fee Rate:', feeRate, 'sat/vB');
    
    const amountSats = Math.round(amountBTC * 1e8);
    console.log('🔷 [BTC] Amount (sats):', amountSats);
    
    // --------------------------------------------------------
    // 💎 PREMIUM CHECK & GOVERNANCE FEE CALCULATION
    // --------------------------------------------------------
    const { WalletStorageService } = await import('../../utils/walletStorage');
    const isPremium = await WalletStorageService.isPremiumActive();
    console.log('💎 [BTC] Premium status:', isPremium);
    
    let governanceFee = 0;
    let recipientAmount = amountBTC;  // ✅ Recipient ALWAYS gets full amount
    
    if (!isPremium) {
      // Calculate governance fee (1.5% for BTC) - FEE IS ON TOP, NOT DEDUCTED
      governanceFee = calculateFee(amountBTC, 'BTC');
      console.log('💰 [BTC] Governance fee (ON TOP):', governanceFee, 'BTC (', Math.round(governanceFee * 1e8), 'sats )');
      console.log('💰 [BTC] Recipient receives (FULL AMOUNT):', recipientAmount, 'BTC (', Math.round(recipientAmount * 1e8), 'sats )');
      console.log('💰 [BTC] Total deducted from wallet:', (amountBTC + governanceFee).toFixed(8), 'BTC');
      console.log('💰 [BTC] Governance wallet:', GOVERNANCE_WALLETS.BTC);
    } else {
      console.log('💎 [BTC] Premium user - ZERO governance fees!');
    }
    
    const recipientSats = Math.round(recipientAmount * 1e8);
    const governanceFeeSats = Math.round(governanceFee * 1e8);
    const totalAmountSats = recipientSats + governanceFeeSats;  // ✅ Total to send (recipient + fee)

    // ========================================================
    // BRANCH: WIF vs MULTI-KEY HD
    // ========================================================
    let selected: WalletUtxo[];
    let total: number;
    let feeEstimate: number;
    let root: any = null; // BIP32 root for HD wallets
    let singleKeyPair: any = null; // ECPair for WIF wallets
    
    if (isHDWallet) {
      // --------------------------------------------------------
      // 🔍 MULTI-KEY HD: Use cached UTXOs or discover wallet UTXOs
      // --------------------------------------------------------
      let walletUtxos: WalletUtxo[];
      
      if (cachedUtxos && cachedUtxos.length > 0) {
        console.log('⚡ [BTC] Using PRE-FETCHED UTXOs (INSTANT MODE):', cachedUtxos.length, 'UTXOs');
        walletUtxos = cachedUtxos;
      } else {
        console.log('🔍 [BTC] MULTI-KEY HD: Discovering wallet UTXOs...');
        walletUtxos = await this.discoverWalletUtxos(mnemonicOrPrivateKey, derivationPath);
        console.log('🔍 [BTC] Discovered:', walletUtxos.length, 'UTXOs');
      }

      if (!walletUtxos || walletUtxos.length === 0) {
        throw new Error("No UTXOs available in HD wallet");
      }
      
      const totalValue = walletUtxos.reduce((sum, u) => sum + u.value, 0);
      console.log('🔷 [BTC] Total UTXO value:', totalValue, 'sats');

      const result = this.selectWalletUtxosForTarget(walletUtxos, totalAmountSats, feeRate);
      selected = result.selected;
      total = result.total;
      feeEstimate = result.feeEstimate;
      
      // Prepare BIP32 root for multi-key signing
      const normalized = normalizeMnemonic(mnemonicOrPrivateKey);
      const seed = bip39.mnemonicToSeedSync(normalized);
      root = bip32.fromSeed(seed);
      
    } else {
      // --------------------------------------------------------
      // 🔑 WIF/SINGLE-KEY: Use cached UTXOs or fetch from single address
      // --------------------------------------------------------
      if (!from) {
        throw new Error("WIF mode requires 'from' address parameter");
      }
      
      let walletUtxos: WalletUtxo[];
      
      if (cachedUtxos && cachedUtxos.length > 0) {
        console.log('⚡ [BTC] WIF LIGHTNING MODE: Using PRE-FETCHED UTXOs (INSTANT):', cachedUtxos.length, 'UTXOs');
        walletUtxos = cachedUtxos;
      } else {
        console.log('🔑 [BTC] WIF/SINGLE-KEY: Fetching UTXOs from', from);
        const client = await ElectrumConnectionManager.getInstance().getClient('BTC');
        const rawUtxos = await client.listUnspent(from);
        
        if (!rawUtxos || rawUtxos.length === 0) {
          throw new Error("No UTXOs available at address");
        }
        
        // Convert to WalletUtxo format (all share same dummy path for WIF)
        walletUtxos = rawUtxos.map(u => ({
          txid: u.tx_hash,
          vout: u.tx_pos,
          value: u.value,
          address: from,
          path: "m/single-key", // Dummy path for WIF wallets
        }));
      }
      
      const totalValue = walletUtxos.reduce((sum, u) => sum + u.value, 0);
      console.log('🔷 [BTC] Total UTXO value:', totalValue, 'sats');
      
      const result = this.selectWalletUtxosForTarget(walletUtxos, totalAmountSats, feeRate);
      selected = result.selected;
      total = result.total;
      feeEstimate = result.feeEstimate;
      
      // Prepare single ECPair for WIF signing
      singleKeyPair = ECPair.fromPrivateKey(Buffer.from(mnemonicOrPrivateKey, "hex"));
    }

    console.log('🔷 [BTC] Selected UTXOs:', selected.length, 'Total:', total, 'sats');
    console.log('🔷 [BTC] Fee estimate:', feeEstimate, 'sats');

    // --------------------------------------------------------
    // 🔨 Build PSBT (same for both modes)
    // --------------------------------------------------------
    const psbt = new bitcoin.Psbt({
      network: bitcoin.networks.bitcoin,
    });

    // Inputs - add selected UTXOs with witness scripts
    for (const u of selected) {
      let publicKey: Buffer;
      
      if (isHDWallet && root) {
        // HD: Derive the child key for this UTXO's path
        const child = root.derivePath(u.path);
        if (!child.privateKey) {
          throw new Error(`Failed to derive key for path ${u.path}`);
        }
        publicKey = child.publicKey;
      } else if (singleKeyPair) {
        // WIF: Use single public key
        publicKey = singleKeyPair.publicKey;
      } else {
        throw new Error("No signing key available");
      }

      const payment = bitcoin.payments.p2wpkh({
        pubkey: publicKey,
        network: bitcoin.networks.bitcoin,
      });

      if (!payment.output) {
        throw new Error(`Failed to compute P2WPKH script for ${u.path}`);
      }

      psbt.addInput({
        hash: u.txid,
        index: u.vout,
        witnessUtxo: {
          script: payment.output,
          value: u.value,
        },
      });
      console.log(`🔑 [BTC] Added input: ${u.txid}:${u.vout} (${u.path})`);
    }

    // --------------------------------------------------------
    // Fees - DYNAMIC output count based on governance fee + change
    // --------------------------------------------------------
    const inputCount = psbt.data.inputs.length;
    
    // Calculate number of outputs: recipient + governance (if not premium) + change (if enough)
    const baseOutputCount = isPremium ? 1 : 2; // recipient + governance (unless premium)
    
    // First, estimate fee assuming NO change output
    let estimatedVbytes = 10 + inputCount * 68 + baseOutputCount * 31;
    let fee = estimatedVbytes * feeRate;
    let change = total - totalAmountSats - fee;  // ✅ Use totalAmountSats (includes governance fee)

    // If change is above dust (546 sats), we'll have an additional change output
    if (change > 546) {
      estimatedVbytes = 10 + inputCount * 68 + (baseOutputCount + 1) * 31;
      fee = estimatedVbytes * feeRate;
      change = total - totalAmountSats - fee;  // ✅ Use totalAmountSats (includes governance fee)
    }

    console.log('🔷 [BTC] Inputs:', inputCount, 'Estimated vBytes:', estimatedVbytes, 'Fee:', fee, 'sats');
    console.log('🔷 [BTC] Change:', change, 'sats');

    if (change < 0) {
      throw new Error(`Insufficient funds for fee: have ${total} sats, need ${amountSats + fee} sats (${amountSats} amount + ${fee} fee)`);
    }

    // --------------------------------------------------------
    // PRIVACY: Derive HD change address (not sender address!)
    // --------------------------------------------------------
    let changeAddress: string | undefined;
    let newChangeIndex: number | undefined;

    if (change > 546 && isHDWallet) {
      const changeResult = await this.deriveNextUnusedChangeAddress(
        mnemonicOrPrivateKey,
        changeIndex || 0,
        derivationPath
      );
      changeAddress = changeResult.address;
      newChangeIndex = changeResult.index + 1; // Increment for next send
      console.log(`🔑 [BTC] Using HD change address: ${changeAddress} (next index: ${newChangeIndex})`);
    } else if (change > 546 && from) {
      // WIF mode: use sender address for change (privacy leak, but no HD available)
      changeAddress = from;
      console.warn('⚠️ [BTC] WIF mode - change going to sender address (privacy leak!)');
    }

    // --------------------------------------------------------
    // OUTPUTS: Recipient + Governance Fee (if not premium)
    // --------------------------------------------------------
    
    // Output 1: Recipient gets the net amount (after governance fee)
    psbt.addOutput({
      address: to,
      value: recipientSats,
    });
    console.log('✅ [BTC] Added recipient output:', recipientSats, 'sats to', to);
    
    // Output 2: Governance fee (if not premium)
    if (!isPremium && governanceFeeSats > 0) {
      psbt.addOutput({
        address: GOVERNANCE_WALLETS.BTC,
        value: governanceFeeSats,
      });
      console.log('💰 [BTC] Added governance fee output:', governanceFeeSats, 'sats to', GOVERNANCE_WALLETS.BTC);
    }

    if (change > 546 && changeAddress) {
      psbt.addOutput({
        address: changeAddress,
        value: change,
      });
      console.log('🔷 [BTC] Added change output:', change, 'sats to', changeAddress);
    } else if (change > 0) {
      console.log('🔷 [BTC] Change too small for output (dust), adding to fee:', change, 'sats');
    }

    // --------------------------------------------------------
    // 🔐 SIGNING: Multi-key HD vs Single-key WIF
    // --------------------------------------------------------
    if (isHDWallet && root) {
      console.log('🔐 [BTC] Signing inputs with multi-key HD derivation...');
      for (let i = 0; i < selected.length; i++) {
        const u = selected[i];
        const child = root.derivePath(u.path);
        
        if (!child.privateKey) {
          throw new Error(`Failed to derive key for input ${i} (path: ${u.path})`);
        }

        const keyPair = ECPair.fromPrivateKey(child.privateKey);
        psbt.signInput(i, keyPair);
        console.log(`✅ [BTC] Signed input ${i} with key from ${u.path}`);
      }
    } else if (singleKeyPair) {
      console.log('🔐 [BTC] Signing all inputs with single WIF key...');
      psbt.signAllInputs(singleKeyPair);
      console.log(`✅ [BTC] Signed ${selected.length} inputs with WIF key`);
    } else {
      throw new Error('No signing key available (internal error)');
    }

    // Validator for validateSignaturesOfAllInputs
    const validator = (
      pubkey: Buffer,
      msghash: Buffer,
      signature: Buffer,
    ): boolean => {
      return ECPair.fromPublicKey(pubkey).verify(msghash, signature);
    };

    psbt.validateSignaturesOfAllInputs(validator);
    console.log('✅ [BTC] All signatures validated');
    
    psbt.finalizeAllInputs();
    console.log('✅ [BTC] All inputs finalized');

    const rawTx = psbt.extractTransaction().toHex();
    console.log('🔷 [BTC] Transaction built, hex length:', rawTx.length);
    console.log('🔷 [BTC] Raw TX (first 100 chars):', rawTx.substring(0, 100));

    // --------------------------------------------------------
    // Broadcast via ElectrumX
    // --------------------------------------------------------
    console.log('🔷 [BTC] Broadcasting to BTC ElectrumX...');
    const client = await ElectrumConnectionManager.getInstance().getClient('BTC');
    const txid = await client.broadcastTransaction(rawTx);
    console.log('🔷 [BTC] ✅ BROADCAST SUCCESS! TXID:', txid);
    
    // --------------------------------------------------------
    // UPDATE changeIndex in WalletData (HD wallets only)
    // --------------------------------------------------------
    if (newChangeIndex !== undefined && isHDWallet) {
      try {
        const { WalletStorageService } = await import('../../utils/walletStorage');
        await WalletStorageService.updateChangeIndex('BTC', newChangeIndex);
        console.log(`🔑 [BTC] Updated changeIndex to ${newChangeIndex}`);
      } catch (error) {
        console.error('⚠️ [BTC] Failed to update changeIndex:', error);
      }
    }
    
    console.log('🔷 [BTC] sendTransaction END');
    return txid;
  }
}

