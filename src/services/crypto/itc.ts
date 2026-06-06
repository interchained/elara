// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import * as interchained from "interchainedjs-lib";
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
  path: string; // full derivation path (e.g. m/84'/9999'/0'/0/0)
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

export interface ITCWalletKeys {
  mnemonic: string;
  address: string;
  publicKey: string;
  privateKey: string;
  wif?: string; // WIF format private key (for imports)
  watchOnly?: boolean; // True if this is a watch-only wallet
  changeAddressIndex?: number; // Track change address derivation
}

export interface ITCStakingInfo {
  isStaking: boolean;
  stakedAmount: number;
  rewards: number;
  apy: number;
}

export interface ITCAddress {
  address: string;
  publicKey: string;
  privateKey: string;
  path: string;
}

export class ITCCrypto {
  // 🔵 BLUE WALLET STANDARD - Multi-path support
  // Using coin type 0 (Bitcoin's) for maximum legacy wallet compatibility
  // This is the de facto standard used by Blue Wallet ITC forks and most wallets
  private static readonly ACCOUNT_BIP84_NATIVE = "m/84'/0'/0'"; // Native SegWit (itc1q...)
  private static readonly ACCOUNT_BIP49_WRAPPED = "m/49'/0'/0'"; // Wrapped SegWit
  private static readonly ACCOUNT_BIP44_LEGACY = "m/44'/0'/0'"; // Legacy
  private static readonly ACCOUNT_P2PKH = "m/0'"; // Alternative P2PKH path (Blue Wallet)
  
  private static readonly ACCOUNT_PATH = "m/84'/0'/0'";       // Account level (for UTXO discovery)
  private static readonly RECEIVE_PATH = "m/84'/0'/0'/0";     // Receive addresses (branch 0)
  private static readonly CHANGE_PATH = "m/84'/0'/0'/1";      // Change addresses (branch 1)

  private static readonly NETWORK = interchained.networks.bitcoin; // Already configured with bech32: 'itc'

  static generateWallet(): ITCWalletKeys {
    const mnemonic = bip39.generateMnemonic();
    return this.walletFromMnemonic(mnemonic);
  }

  static walletFromMnemonic(
    mnemonic: string,
    addressIndex: number = 0,
    customBasePath?: string, // Optional custom path for legacy wallets
  ): ITCWalletKeys {
    // Normalize whitespace (handle copy-paste with extra spaces/tabs/newlines)
    const normalized = mnemonic.trim().toLowerCase().split(/\s+/).filter(w => w).join(' ');
    
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);

    // Use custom path if provided, otherwise default to ACCOUNT_PATH
    const accountPath = customBasePath || this.ACCOUNT_PATH;
    const path = `${accountPath}/0/${addressIndex}`;  // branch 0 (receive) + index
    const child = root.derivePath(path);

    if (!child.privateKey) {
      throw new Error("Failed to derive private key");
    }

    const { address } = interchained.payments.p2wpkh({
      pubkey: child.publicKey,
      network: this.NETWORK,
    });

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
    customBasePath?: string  // Optional custom derivation path (for Blue Wallet compatibility)
  ): ITCAddress {
    // Normalize whitespace
    const normalized = mnemonic.trim().toLowerCase().split(/\s+/).filter(w => w).join(' ');
    
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);
    
    // Use custom path if provided, otherwise default to account path
    const basePath = customBasePath || this.ACCOUNT_PATH;
    const path = `${basePath}/1/${changeIndex}`;  // branch 1 (change) + index
    const child = root.derivePath(path);

    if (!child.privateKey) {
      throw new Error("Failed to derive change address");
    }

    const { address } = interchained.payments.p2wpkh({
      pubkey: child.publicKey,
      network: this.NETWORK,
    });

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

  /**
   * 🔵 Scan ITC derivation paths - Use BTC path as priority hint
   * @param mnemonic - BIP39 mnemonic phrase
   * @param priorityPath - BTC detected path to check first (Blue Wallet compatibility)
   * @returns Address info with detected path, or null if no balance
   */
  static async scanDerivationPaths(
    mnemonic: string,
    priorityPath?: string
  ): Promise<{ address: string; path: string; balance: number } | null> {
    // Normalize whitespace
    const normalized = mnemonic.trim().toLowerCase().split(/\s+/).filter(w => w).join(' ');
    
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);
    const client = await ElectrumConnectionManager.getInstance().getClient('ITC');

    // Build paths to check (priority path first, then default)
    const pathsToCheck: string[] = [];
    if (priorityPath) {
      pathsToCheck.push(priorityPath); // Check BTC path first (Blue Wallet standard)
    }
    if (!pathsToCheck.includes(this.ACCOUNT_PATH)) {
      pathsToCheck.push(this.ACCOUNT_PATH); // Fallback to default
    }

    console.log(`🔵 [ITC] Scanning ${pathsToCheck.length} path(s)...`);

    // Check each path
    for (const accountPath of pathsToCheck) {
      try {
        const path = `${accountPath}/0/0`; // branch 0 (receive), index 0
        const child = root.derivePath(path);

        if (!child.privateKey) {
          console.log(`⚠️ [ITC] Failed to derive key for ${accountPath}`);
          continue;
        }

        const { address } = interchained.payments.p2wpkh({
          pubkey: child.publicKey,
          network: this.NETWORK,
        });

        if (!address) {
          console.log(`⚠️ [ITC] Failed to generate address for ${accountPath}`);
          continue;
        }

        console.log(`🔎 [ITC] Checking ${accountPath}: ${address}`);

        // Check balance via ElectrumX
        const balanceResult = await client.getBalance(address);
        const totalBalance = balanceResult.confirmed + balanceResult.unconfirmed;
        
        console.log(`💰 [ITC] Balance: ${totalBalance} sats (${balanceResult.confirmed} confirmed)`);

        if (totalBalance > 0) {
          console.log(`✅ [ITC] Found balance on ${accountPath}!`);
          return { address, path: accountPath, balance: totalBalance };
        }
      } catch (error) {
        console.error(`❌ [ITC] Error checking ${accountPath}:`, error);
      }
    }

    console.log('⚠️ [ITC] No balance found on any path');
    return null;
  }

  /**
   * Scan ALL derivation paths and return results for each
   * (Used for user selection UI)
   */
  static async scanAllDerivationPaths(
    mnemonic: string
  ): Promise<Array<{ path: string; name: string; balance: number; address: string }>> {
    const normalized = mnemonic.trim().toLowerCase().split(/\s+/).filter(w => w).join(' ');
    
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    const client = await ElectrumConnectionManager.getInstance().getClient('ITC');

    const pathsToCheck = [
      { path: this.ACCOUNT_BIP84_NATIVE, name: "BIP84" },
      { path: this.ACCOUNT_BIP49_WRAPPED, name: "BIP49" },
      { path: this.ACCOUNT_BIP44_LEGACY, name: "BIP44" },
      { path: this.ACCOUNT_P2PKH, name: "P2PKH" },
    ];

    console.log("🔍 [ITC] Scanning all derivation paths...");

    const results = await Promise.all(
      pathsToCheck.map(async ({ path: accountPath, name }) => {
        try {
          // Use walletFromMnemonic helper to get first address for display
          const wallet = this.walletFromMnemonic(normalized, 0, accountPath);
          
          // 🔥 CRITICAL FIX: Scan ALL 20+20 addresses (not just first one!)
          // Elara v1 users may have funds in deeper addresses from BlueWallet
          const utxos = await this.discoverWalletUtxos(normalized, accountPath, 20, 20);
          const totalBalance = utxos.reduce((sum, utxo) => sum + utxo.value, 0);
          
          console.log(`✓ [ITC] ${name} (${accountPath}): ${totalBalance} sats across ${utxos.length} UTXOs (first address: ${wallet.address})`);
          
          return {
            path: accountPath,
            name,
            balance: totalBalance,
            address: wallet.address
          };
        } catch (error) {
          console.warn(`⚠️ [ITC] Failed to check ${name}:`, error);
          return { path: accountPath, name, balance: 0, address: '' };
        }
      })
    );

    return results;
  }

  /**
   * Import wallet from WIF (Wallet Import Format) private key
   * Same WIF key works for both BTC and ITC (same secp256k1 curve)
   * @param wif - WIF private key string
   * @returns Wallet keys (without mnemonic)
   */
  static importFromWIF(wif: string): ITCWalletKeys {
    try {
      const keyPair = ECPair.fromWIF(wif, this.NETWORK);

      if (!keyPair.privateKey) {
        throw new Error("Invalid WIF key - no private key");
      }

      const { address } = interchained.payments.p2wpkh({
        pubkey: keyPair.publicKey,
        network: this.NETWORK,
      });

      if (!address) {
        throw new Error("Failed to generate ITC address from WIF");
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
        `Invalid WIF private key for ITC: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      );
    }
  }

  static validateAddress(address: string): boolean {
    try {
      if (!address || typeof address !== "string") return false;
      interchained.address.toOutputScript(
        address,
        this.NETWORK,
      );
      return true;
    } catch (error) {
      console.error("ITC address validation error:", error);
      return false;
    }
  }

  static async getStakingInfo(address: string): Promise<ITCStakingInfo> {
    // Mock staking info - would integrate with Interchained node
    return {
      isStaking: true,
      stakedAmount: 1000,
      rewards: 12.5,
      apy: 12.5,
    };
  }

  static async stake(
    address: string,
    amount: number,
    privateKey: string,
  ): Promise<string> {
    // Mock staking transaction - would create actual staking tx
    return "staking_tx_hash_" + Date.now();
  }

  static async unstake(
    address: string,
    amount: number,
    privateKey: string,
  ): Promise<string> {
    // Mock unstaking transaction
    return "unstaking_tx_hash_" + Date.now();
  }

  static async claimRewards(
    address: string,
    privateKey: string,
  ): Promise<string> {
    // Mock claim rewards transaction
    return "claim_rewards_tx_hash_" + Date.now();
  }

  /**
   * Build and sign ITC transaction using low-level Transaction API (no PSBT/bip174)
   * @param to - Recipient ITC address
   * @param amountSats - Amount in satoshis
   * @param privateKeyHex - Private key for signing
   * @param utxos - Available UTXOs with {txid, vout, value}
   * @param changeAddress - ITC address to send change to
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
    const keyPair = ECPair.fromPrivateKey(Buffer.from(privateKeyHex, "hex"));
    const tx = new interchained.Transaction();

    // Convert ITC addresses to bc1 format for transaction building
    const toBtc = to.startsWith("itc1") ? "bc1" + to.substring(4) : to;
    const changeBtc = changeAddress.startsWith("itc1")
      ? "bc1" + changeAddress.substring(4)
      : changeAddress;

    // Add inputs
    let totalInput = 0;
    utxos.forEach((utxo) => {
      const txHash = Buffer.from(utxo.txid, "hex").reverse();
      tx.addInput(txHash, utxo.vout);
      totalInput += utxo.value;
    });

    // Estimate fee
    const estimatedSize = 10 + 148 * utxos.length + 34 * 2;
    const fee = Math.ceil(estimatedSize * feeRate);
    const change = totalInput - amountSats - fee;

    // Add recipient output
    const recipientOutput = interchained.payments.p2wpkh({
      address: toBtc,
      network: this.NETWORK,
    });
    tx.addOutput(recipientOutput.output!, BigInt(amountSats));

    // Add change output if above dust
    if (change > 546) {
      const changeOutput = interchained.payments.p2wpkh({
        address: changeBtc,
        network: this.NETWORK,
      });
      tx.addOutput(changeOutput.output!, BigInt(change));
    }

    // Sign each input manually
    utxos.forEach((utxo, idx) => {
      const p2wpkh = interchained.payments.p2wpkh({
        pubkey: keyPair.publicKey,
        network: this.NETWORK,
      });

      const sighash = tx.hashForWitnessV0(
        idx,
        p2wpkh.output!,
        BigInt(utxo.value),
        interchained.Transaction.SIGHASH_ALL,
      );

      // const signature = keyPair.sign(sighash);
      const signature = keyPair.sign(Buffer.from(sighash));
      const sigEncoded = interchained.script.signature.encode(
        signature,
        interchained.Transaction.SIGHASH_ALL,
      );

      tx.setWitness(idx, [sigEncoded, keyPair.publicKey]);
    });

    return tx.toHex();
  }

  /**
   * Send ITC transaction via ElectrumX
   * @param from - Sender ITC address
   * @param to - Recipient ITC address
   * @param amount - Amount in ITC
   * @param privateKey - Private key for signing
   * @returns Transaction hash
   */
  /**
   * Derive next unused HD change address for privacy
   * Scans from current changeIndex until finding an unused address via ElectrumX
   * @param mnemonic - BIP39 mnemonic phrase
   * @param startIndex - Starting change address index (from WalletData)
   * @param accountPath - Optional custom account path (default: m/84'/9999'/0' for ITC)
   * @returns { address, index } - Unused change address and its index
   */
  static async deriveNextUnusedChangeAddress(
    mnemonic: string,
    startIndex: number = 0,
    accountPath?: string
  ): Promise<{ address: string; index: number }> {
    const normalized = normalizeMnemonic(mnemonic);
    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }
    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);
    const client = await ElectrumConnectionManager.getInstance().getClient('ITC');

    // Use Blue Wallet change path (m/84'/0'/0'/1/i) or custom account + /1/i
    const baseAccountPath = accountPath || this.ACCOUNT_PATH;

    // Scan from startIndex to find first unused change address (max 10 gap)
    for (let i = startIndex; i < startIndex + 10; i++) {
      const changePath = `${baseAccountPath}/1/${i}`; // /1/ = change branch (BIP44/84 standard)
      const child = root.derivePath(changePath);

      if (!child.privateKey) continue;

      const { address } = interchained.payments.p2wpkh({
        pubkey: child.publicKey,
        network: this.NETWORK,
      });

      if (!address) continue;

      // Check if address has been used (has transaction history)
      try {
        const history = await client.getHistory(address);
        if (history.length === 0) {
          // Unused address found!
          console.log(`🔑 [ITC] Derived unused change address: ${address} (index ${i})`);
          return { address, index: i };
        }
      } catch (error) {
        console.warn(`⚠️ [ITC] Failed to check change address ${i}:`, error);
      }
    }

    // Fallback: use startIndex if all checks failed
    const fallbackPath = `${baseAccountPath}/1/${startIndex}`;
    const child = root.derivePath(fallbackPath);
    if (!child.privateKey) throw new Error("Failed to derive change address");

    const { address } = interchained.payments.p2wpkh({
      pubkey: child.publicKey,
      network: this.NETWORK,
    });

    if (!address) throw new Error("Failed to generate change address");

    console.log(`⚠️ [ITC] Using fallback change address: ${address} (index ${startIndex})`);
    return { address, index: startIndex };
  }

  /**
   * 🔵 Blue Wallet Standard - Discover all ITC UTXOs for an HD wallet
   * Uses BlueWallet standard gap limits (20+20) for full compatibility
   * 
   * Scans BOTH receive (branch 0) AND change (branch 1) to prevent trapped assets!
   * Essential for Elara v1 imports where funds may be in deeper addresses.
   * 
   * @param mnemonic - BIP39 mnemonic phrase
   * @param accountPath - Optional specific account path (defaults to Blue Wallet standard)
   * @param externalGap - Gap limit for receive addresses (default: 20 - BlueWallet standard)
   * @param changeGap - Gap limit for change addresses (default: 20 - BlueWallet standard)
   * @returns Array of all UTXOs with their derivation paths
   */
  static async discoverWalletUtxos(
    mnemonic: string,
    accountPath?: string,
    externalGap: number = 20,
    changeGap: number = 20
  ): Promise<WalletUtxo[]> {
    const normalized = normalizeMnemonic(mnemonic);

    if (!bip39.validateMnemonic(normalized)) {
      throw new Error("Invalid mnemonic phrase");
    }

    // 🔵 Blue Wallet standard path only (simplified - no multi-path complexity)
    const STANDARD_PATH = this.ACCOUNT_PATH; // m/84'/0'/0' - Blue Wallet standard

    const seed = bip39.mnemonicToSeedSync(normalized);
    const root = bip32.fromSeed(seed);
    const client = await ElectrumConnectionManager.getInstance().getClient("ITC");

    // 🔵 Use Blue Wallet standard (clean up path if needed)
    let finalPath = accountPath ? accountPath.replace(/\/0$/, "") : STANDARD_PATH;
    console.log(`🔵 [ITC] Using Blue Wallet path: ${finalPath}`);

    // 🟣 3. Perform gap-limit scan on both receive + change branches
    const utxos: WalletUtxo[] = [];

    // ⚡ OPTIMIZATION #2: Memoized derivations (2x faster)
    const deriveCache = new Map<string, { address: string; path: string } | null>();
    
    const deriveAddress = (branch: 0 | 1, index: number) => {
      const cacheKey = `${branch}-${index}`;
      
      if (deriveCache.has(cacheKey)) {
        return deriveCache.get(cacheKey);
      }

      const path = `${finalPath}/${branch}/${index}`;
      const node = root.derivePath(path);
      if (!node.privateKey) {
        deriveCache.set(cacheKey, null);
        return null;
      }

      const { address } = interchained.payments.p2wpkh({
        pubkey: node.publicKey,
        network: this.NETWORK,
      });

      if (!address) {
        deriveCache.set(cacheKey, null);
        return null;
      }

      const result = { address, path };
      deriveCache.set(cacheKey, result);
      return result;
    };

    // ⚡ OPTIMIZATION #1: Parallelized UTXO scanning (5-10x faster)
    // Scan external (branch 0) + change (branch 1)
    for (let branch of [0, 1] as const) {
      const gap = branch === 0 ? externalGap : changeGap;
      const branchName = branch === 0 ? "receive" : "change";

      console.log(`🔍 [ITC] Scanning ${branchName} branch (${gap} addresses) in parallel...`);

      // Build all requests in parallel
      const requests: Promise<{ derived: { address: string; path: string }; utxos: any[] }>[] = [];
      
      for (let i = 0; i < gap; i++) {
        const derived = deriveAddress(branch, i);
        if (!derived) continue;

        // Add promise to batch (don't await yet!)
        requests.push(
          client.listUnspent(derived.address)
            .then(utxos => ({ derived, utxos }))
            .catch(err => {
              console.warn(`⚠️ [ITC] Failed to list unspent for ${derived.address}:`, err);
              return { derived, utxos: [] };
            })
        );
      }

      // ⚡ Execute all requests in parallel
      const results = await Promise.all(requests);

      // Process results
      for (const { derived, utxos: addrUtxos } of results) {
        if (!addrUtxos || addrUtxos.length === 0) continue;

        for (const u of addrUtxos) {
          utxos.push({
            txid: u.tx_hash,
            vout: u.tx_pos,
            value: u.value,
            address: derived.address,
            path: derived.path,
          });
        }
      }
    }

    console.log(`🟣 [ITC] Found ${utxos.length} UTXOs total across all branches`);
    return utxos;
  }

  /**
   * 🎯 Multi-key UTXO selector - keeps derivation paths intact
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
      const outputCount = 2; // recipient + change (governance handled later)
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
   * 🚀 ITC PSBT builder - Supports BOTH WIF and Multi-key HD wallets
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
    to: string,                        // Recipient address (itc1...)
    amountBTC: number,                 // Amount to recipient in ITC
    mnemonicOrPrivateKey: string,      // Mnemonic (24 words) OR privateKeyHex (64 chars)
    feeRate: number = 2,               // sat/vbyte
    changeIndex?: number,              // Current change index (HD wallets only)
    derivationPath?: string,           // Optional custom derivation path (HD wallets only)
    from?: string,                     // From address (WIF mode only)
    cachedUtxos?: WalletUtxo[]         // ⚡ PRE-FETCHED UTXOs (skip discovery for millisecond broadcast)
  ): Promise<string> {
    // Detect wallet type: Mnemonic (12-24 words) vs WIF/PrivateKey (64 hex chars)
    const isHDWallet = mnemonicOrPrivateKey.split(' ').length >= 12;
    
    console.log("🟣 [ITC] sendTransaction START -", isHDWallet ? 'MULTI-KEY HD' : 'WIF/Single-Key');
    console.log("🟣 [ITC] To:", to, "Amount:", amountBTC, "ITC", "FeeRate:", feeRate);

    const amountSats = Math.round(amountBTC * 1e8);

    // --------------------------------------------------------
    // 💎 PREMIUM CHECK & GOVERNANCE FEE CALCULATION
    // --------------------------------------------------------
    const { WalletStorageService } = await import("../../utils/walletStorage");
    const isPremium = await WalletStorageService.isPremiumActive();
    console.log("💎 [ITC] Premium status:", isPremium);

    let governanceFee = 0;
    let recipientAmount = amountBTC; // ✅ Recipient ALWAYS gets full amount

    if (!isPremium) {
      // Calculate governance fee (5.25% for ITC) - FEE IS ON TOP, NOT DEDUCTED
      governanceFee = calculateFee(amountBTC, "ITC");
      console.log("💰 [ITC] Governance fee (ON TOP):", governanceFee, "ITC");
      console.log("💰 [ITC] Recipient receives (FULL AMOUNT):", recipientAmount, "ITC");
      console.log("💰 [ITC] Total deducted from wallet:", (amountBTC + governanceFee).toFixed(8), "ITC");
      console.log("💰 [ITC] Governance wallet:", GOVERNANCE_WALLETS.ITC);
    } else {
      console.log("💎 [ITC] Premium user - ZERO governance fees!");
    }

    const recipientSats = Math.round(recipientAmount * 1e8);
    const governanceFeeSats = Math.round(governanceFee * 1e8);
    const totalAmountSats = recipientSats + governanceFeeSats; // ✅ Total to send (recipient + governance)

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
        console.log('⚡ [ITC] Using PRE-FETCHED UTXOs (INSTANT MODE):', cachedUtxos.length, 'UTXOs');
        walletUtxos = cachedUtxos;
      } else {
        console.log('🔍 [ITC] MULTI-KEY HD: Discovering wallet UTXOs...');
        const normalized = normalizeMnemonic(mnemonicOrPrivateKey);
        if (!bip39.validateMnemonic(normalized)) {
          throw new Error("Invalid mnemonic phrase");
        }
        
        const accountPath = derivationPath || this.ACCOUNT_PATH;
        walletUtxos = await this.discoverWalletUtxos(
          normalized,
          accountPath,
          10, // BIP44 optimized: 10 receive addresses
          10  // BIP44 optimized: 10 change addresses
        );
      }

      if (!walletUtxos || walletUtxos.length === 0) {
        throw new Error("No UTXOs available in HD wallet");
      }

      const totalValue = walletUtxos.reduce((sum, u) => sum + u.value, 0);
      console.log("🟣 [ITC] Wallet UTXOs:", walletUtxos.length, "Total:", totalValue, "sats");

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
        console.log('⚡ [ITC] WIF LIGHTNING MODE: Using PRE-FETCHED UTXOs (INSTANT):', cachedUtxos.length, 'UTXOs');
        walletUtxos = cachedUtxos;
      } else {
        console.log('🔑 [ITC] WIF/SINGLE-KEY: Fetching UTXOs from', from);
        const client = await ElectrumConnectionManager.getInstance().getClient('ITC');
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
      console.log('🟣 [ITC] Total UTXO value:', totalValue, 'sats');
      
      const result = this.selectWalletUtxosForTarget(walletUtxos, totalAmountSats, feeRate);
      selected = result.selected;
      total = result.total;
      feeEstimate = result.feeEstimate;
      
      // Prepare single ECPair for WIF signing
      singleKeyPair = ECPair.fromPrivateKey(Buffer.from(mnemonicOrPrivateKey, "hex"));
    }

    console.log("🟣 [ITC] Selected UTXOs:", selected.length, "Total:", total, "FeeEstimate:", feeEstimate);

    // --------------------------------------------------------
    // 🔨 Build PSBT with correct script per UTXO
    // --------------------------------------------------------
    const psbt = new interchained.Psbt({
      network: this.NETWORK,
    });

    // Add inputs with correct script per UTXO
    for (const u of selected) {
      const payment = interchained.payments.p2wpkh({
        address: u.address,
        network: this.NETWORK,
      });

      if (!payment.output) {
        throw new Error(`Failed to build script for UTXO address ${u.address}`);
      }

      psbt.addInput({
        hash: u.txid,
        index: u.vout,
        witnessUtxo: {
          script: Uint8Array.from(payment.output),
          value: BigInt(u.value),
        },
      });
    }

    // --------------------------------------------------------
    // ⚙️ Fee & change calculation (dynamic outputs)
    // --------------------------------------------------------
    const inputCount = psbt.data.inputs.length;
    const baseOutputCount = isPremium ? 1 : 2; // recipient + governance
    let estimatedVbytes = 10 + inputCount * 68 + baseOutputCount * 31;
    let fee = estimatedVbytes * feeRate;
    let change = total - totalAmountSats - fee; // ✅ totalAmountSats includes governance fee

    if (change > 546) {
      estimatedVbytes = 10 + inputCount * 68 + (baseOutputCount + 1) * 31;
      fee = estimatedVbytes * feeRate;
      change = total - totalAmountSats - fee;
    }

    console.log("🟣 [ITC] Inputs:", inputCount, "vBytes:", estimatedVbytes, "Fee:", fee, "Change:", change);

    if (change < 0) {
      throw new Error(
        `Insufficient funds: have ${total} sats, need ${totalAmountSats + fee} sats ` +
        `(${recipientSats} recipient + ${governanceFeeSats} governance + ${fee} fee)`
      );
    }

    // --------------------------------------------------------
    // 🔑 Derive HD change address (multi-key safe)
    // --------------------------------------------------------
    let changeAddress: string | undefined;
    let newChangeIndex: number | undefined;

    if (change > 546 && isHDWallet) {
      const normalized = normalizeMnemonic(mnemonicOrPrivateKey);
      const accountPath = derivationPath || this.ACCOUNT_PATH;
      const currentChangeIndex = changeIndex || 0;
      const changeResult = await this.deriveNextUnusedChangeAddress(
        normalized,
        currentChangeIndex,
        accountPath,
      );
      changeAddress = changeResult.address;
      newChangeIndex = changeResult.index + 1;
      console.log(`🔑 [ITC] Using HD change address: ${changeAddress} (next index: ${newChangeIndex})`);
    } else if (change > 546 && from) {
      // WIF mode: use sender address for change (privacy leak, but no HD available)
      changeAddress = from;
      console.warn('⚠️ [ITC] WIF mode - change going to sender address (privacy leak!)');
    }

    // --------------------------------------------------------
    // 📤 Outputs: recipient + governance + change
    // --------------------------------------------------------
    psbt.addOutput({
      address: to,
      value: BigInt(recipientSats),
    });
    console.log("✅ [ITC] Added recipient output:", recipientSats, "sats to", to);

    if (!isPremium && governanceFeeSats > 0) {
      psbt.addOutput({
        address: GOVERNANCE_WALLETS.ITC,
        value: BigInt(governanceFeeSats),
      });
      console.log("💰 [ITC] Added governance fee output:", governanceFeeSats, "sats to", GOVERNANCE_WALLETS.ITC);
    }

    if (change > 546 && changeAddress) {
      psbt.addOutput({
        address: changeAddress,
        value: BigInt(change),
      });
      console.log("🟣 [ITC] Added change output:", change, "sats ->", changeAddress);
    } else if (change > 0) {
      console.log("🟣 [ITC] Change dust, added to fee:", change, "sats");
    }

    // --------------------------------------------------------
    // ✍️ SIGNING: Multi-key HD vs Single-key WIF
    // --------------------------------------------------------
    if (isHDWallet && root) {
      console.log('🔐 [ITC] Signing inputs with multi-key HD derivation...');
      for (let i = 0; i < selected.length; i++) {
        const utxo = selected[i];

        const child = root.derivePath(utxo.path);
        if (!child.privateKey) {
          throw new Error(`Missing private key for path ${utxo.path}`);
        }

        const keyPair = ECPair.fromPrivateKey(child.privateKey);

        const signer = {
          publicKey: Uint8Array.from(keyPair.publicKey),
          network: this.NETWORK,
          sign: (hash: Uint8Array, lowR?: boolean): Uint8Array => {
            const sig = keyPair.sign(Buffer.from(hash), lowR);
            return Uint8Array.from(sig);
          },
        };

        psbt.signInput(i, signer);
        console.log(`✅ [ITC] Signed input ${i} with key from ${utxo.path}`);
      }
    } else if (singleKeyPair) {
      console.log('🔐 [ITC] Signing all inputs with single WIF key...');
      const signer = {
        publicKey: Uint8Array.from(singleKeyPair.publicKey),
        network: this.NETWORK,
        sign: (hash: Uint8Array, lowR?: boolean): Uint8Array => {
          const sig = singleKeyPair.sign(Buffer.from(hash), lowR);
          return Uint8Array.from(sig);
        },
      };
      
      for (let i = 0; i < selected.length; i++) {
        psbt.signInput(i, signer);
      }
      console.log(`✅ [ITC] Signed ${selected.length} inputs with WIF key`);
    } else {
      throw new Error('No signing key available (internal error)');
    }

    // ✅ Validator using ECPair verify
    const validator = (
      pubkey: Uint8Array,
      msghash: Uint8Array,
      signature: Uint8Array,
    ): boolean => {
      return ECPair.fromPublicKey(Buffer.from(pubkey)).verify(
        Buffer.from(msghash),
        Buffer.from(signature),
      );
    };

    psbt.validateSignaturesOfAllInputs(validator);
    psbt.finalizeAllInputs();

    const rawTx = psbt.extractTransaction().toHex();
    console.log("🟣 [ITC] Built TX hex length:", rawTx.length);

    // --------------------------------------------------------
    // 📡 Broadcast via ElectrumX
    // --------------------------------------------------------
    const client = await ElectrumConnectionManager.getInstance().getClient("ITC");
    console.log("🟣 [ITC] Broadcasting TX...");
    const txid = await client.broadcastTransaction(rawTx);
    console.log("🟣 [ITC] ✅ BROADCAST SUCCESS:", txid);

    // --------------------------------------------------------
    // 🔄 Update change index (HD wallets only)
    // --------------------------------------------------------
    if (newChangeIndex !== undefined && isHDWallet) {
      try {
        await WalletStorageService.updateChangeIndex?.("ITC", newChangeIndex);
        console.log(`🔑 [ITC] Updated changeIndex to ${newChangeIndex}`);
      } catch (err) {
        console.error("⚠️ [ITC] Failed to update changeIndex:", err);
      }
    }

    console.log("🟣 [ITC] sendTransaction END");
    return txid;
  }
}


