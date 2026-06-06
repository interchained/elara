// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * ElectrumX Client for Bitcoin and Interchained transaction broadcasting
 * Uses local signing with remote broadcast for security
 * Now uses DirectElectrumClient with native SSL/TLS support
 */

import { DirectElectrumClient } from "./directElectrumClient";

export interface UTXO {
  txid: string;
  vout: number;
  value: number;
  height?: number;
}

export interface ElectrumConfig {
  host: string;
  port: number;
  protocol: "tcp" | "tls";
}

export class ElectrumService {
  private static readonly BTC_MAINNET_SERVER: ElectrumConfig = {
    host: "electrum.blockstream.info",
    port: 50002,
    protocol: "tls",
  };

  private static readonly BTC_TESTNET_SERVER: ElectrumConfig = {
    host: "electrum.blockstream.info",
    port: 60002,
    protocol: "tls",
  };

  private static readonly ITC_MAINNET_SERVER: ElectrumConfig = {
    host: "rx.interchained.org",
    port: 50002,
    protocol: "tls",
  };

  /**
   * Broadcast a signed transaction to the network
   */
  static async broadcastTransaction(
    rawTxHex: string,
    network: "mainnet" | "testnet" = "mainnet",
    coin: "BTC" | "ITC" = "BTC",
  ): Promise<string> {
    const config = this.getServerConfig(network, coin);
    const client = new DirectElectrumClient(config.host, config.port);

    try {
      await client.connect();
      const txHash = await client.broadcastTransaction(rawTxHex);
      console.log("✅ Transaction broadcasted:", txHash);
      return txHash;
    } catch (error) {
      console.error("❌ Broadcast failed:", error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to broadcast transaction: ${errorMessage}`);
    } finally {
      client.close();
    }
  }

  /**
   * Get server configuration based on network and coin
   */
  private static getServerConfig(
    network: "mainnet" | "testnet",
    coin: "BTC" | "ITC",
  ): ElectrumConfig {
    if (coin === "ITC") {
      return this.ITC_MAINNET_SERVER;
    }
    return network === "mainnet"
      ? this.BTC_MAINNET_SERVER
      : this.BTC_TESTNET_SERVER;
  }

  /**
   * Get UTXOs for an address
   */
  static async getUTXOs(
    address: string,
    network: "mainnet" | "testnet" = "mainnet",
    coin: "BTC" | "ITC" = "BTC",
  ): Promise<UTXO[]> {
    const config = this.getServerConfig(network, coin);
    const client = new DirectElectrumClient(config.host, config.port);

    try {
      await client.connect();
      const utxos = await client.listUnspent(address);

      return utxos.map((utxo: any) => ({
        txid: utxo.tx_hash,
        vout: utxo.tx_pos,
        value: utxo.value,
        height: utxo.height,
      }));
    } catch (error) {
      console.error("❌ Failed to fetch UTXOs:", error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to fetch UTXOs: ${errorMessage}`);
    } finally {
      client.close();
    }
  }

  /**
   * Get balance for an address
   */
  static async getBalance(
    address: string,
    network: "mainnet" | "testnet" = "mainnet",
    coin: "BTC" | "ITC" = "BTC",
  ): Promise<{ confirmed: number; unconfirmed: number }> {
    const config = this.getServerConfig(network, coin);
    const client = new DirectElectrumClient(config.host, config.port);

    try {
      await client.connect();
      const balance = await client.getBalance(address);

      return {
        confirmed: balance.confirmed,
        unconfirmed: balance.unconfirmed,
      };
    } catch (error) {
      console.error("❌ Failed to fetch balance:", error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to fetch balance: ${errorMessage}`);
    } finally {
      client.close();
    }
  }

  /**
   * Get transaction history for an address
   */
  static async getHistory(
    address: string,
    network: "mainnet" | "testnet" = "mainnet",
    coin: "BTC" | "ITC" = "BTC",
  ): Promise<any[]> {
    const config = this.getServerConfig(network, coin);
    const client = new DirectElectrumClient(config.host, config.port);

    try {
      await client.connect();
      const history = await client.getHistory(address);
      return history;
    } catch (error) {
      console.error("❌ Failed to fetch history:", error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to fetch history: ${errorMessage}`);
    } finally {
      client.close();
    }
  }

  /**
   * Convert Bitcoin address to script hash (ElectrumX format)
   */
  private static addressToScriptHash(address: string): string {
    // This is a simplified version - in production, use proper script hash calculation
    // For now, return mock for demo purposes
    return address;
  }

  /**
   * Estimate transaction fee
   */
  static async estimateFee(
    blocks: number = 6,
    network: "mainnet" | "testnet" = "mainnet",
    coin: "BTC" | "ITC" = "BTC",
  ): Promise<number> {
    const config = this.getServerConfig(network, coin);
    const client = new DirectElectrumClient(config.host, config.port);

    try {
      await client.connect();
      const feeRate = await client.send("blockchain.estimatefee", [blocks]);

      return feeRate; // satoshis per byte
    } catch (error) {
      console.error("❌ Failed to estimate fee:", error);
      // Return default fee if estimation fails
      return 1; // 1 sat/byte default
    } finally {
      client.close();
    }
  }
}
