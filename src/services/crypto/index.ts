// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { BTCCrypto, type BTCWalletKeys } from './btc';
import { ITCCrypto, type ITCWalletKeys, type ITCStakingInfo } from './itc';

export type CoinType = 'BTC' | 'ITC';

export interface WalletKeys {
  mnemonic: string;
  address: string;
  publicKey: string;
  privateKey: string;
}

export interface MultiCoinWallet {
  btc: BTCWalletKeys;
  itc: ITCWalletKeys;
}

export class CryptoService {
  /**
   * Generate a new multi-coin wallet from a single mnemonic
   * @param mnemonic - Optional mnemonic to restore from
   */
  static generateMultiCoinWallet(mnemonic?: string): MultiCoinWallet {
    const btcWallet = mnemonic 
      ? BTCCrypto.walletFromMnemonic(mnemonic)
      : BTCCrypto.generateWallet();
    const itcWallet = ITCCrypto.walletFromMnemonic(btcWallet.mnemonic);

    return {
      btc: btcWallet,
      itc: itcWallet
    };
  }

  /**
   * Restore multi-coin wallet from mnemonic
   */
  static restoreMultiCoinWallet(mnemonic: string): MultiCoinWallet {
    const btcWallet = BTCCrypto.walletFromMnemonic(mnemonic);
    const itcWallet = ITCCrypto.walletFromMnemonic(mnemonic);

    return {
      btc: btcWallet,
      itc: itcWallet
    };
  }

  /**
   * Generate wallet for specific coin
   */
  static generateWallet(coinType: CoinType): WalletKeys {
    switch (coinType) {
      case 'BTC':
        return BTCCrypto.generateWallet();
      case 'ITC':
        return ITCCrypto.generateWallet();
      default:
        throw new Error(`Unsupported coin type: ${coinType}`);
    }
  }

  /**
   * Validate address for specific coin
   */
  static validateAddress(address: string, coinType: CoinType): boolean {
    switch (coinType) {
      case 'BTC':
        return BTCCrypto.validateAddress(address);
      case 'ITC':
        return ITCCrypto.validateAddress(address);
      default:
        return false;
    }
  }

  /**
   * Get staking info (ITC only)
   */
  static async getStakingInfo(address: string): Promise<ITCStakingInfo> {
    return ITCCrypto.getStakingInfo(address);
  }

  /**
   * Stake ITC tokens
   */
  static async stakeITC(address: string, amount: number, privateKey: string): Promise<string> {
    return ITCCrypto.stake(address, amount, privateKey);
  }

  /**
   * Unstake ITC tokens
   */
  static async unstakeITC(address: string, amount: number, privateKey: string): Promise<string> {
    return ITCCrypto.unstake(address, amount, privateKey);
  }

  /**
   * Claim staking rewards
   */
  static async claimRewards(address: string, privateKey: string): Promise<string> {
    return ITCCrypto.claimRewards(address, privateKey);
  }

  /**
   * Import BTC wallet from WIF private key
   */
  static importFromWIF(wif: string): BTCWalletKeys {
    return BTCCrypto.importFromWIF(wif);
  }

  /**
   * Import BOTH BTC and ITC wallets from the same WIF key
   * Works because both coins use the same secp256k1 curve
   * @param wif - WIF private key string
   * @returns Multi-coin wallet with both BTC and ITC addresses
   */
  static importMultiCoinFromWIF(wif: string): MultiCoinWallet {
    const btcWallet = BTCCrypto.importFromWIF(wif);
    const itcWallet = ITCCrypto.importFromWIF(wif);

    return {
      btc: btcWallet,
      itc: itcWallet
    };
  }
}

export { BTCCrypto, ITCCrypto };
export type { BTCWalletKeys, ITCWalletKeys, ITCStakingInfo };

