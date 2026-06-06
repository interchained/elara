// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// @ts-nocheck
/**
 * Direct ElectrumX Client for Capacitor
 * Works with @elara/capacitor-electrum-tcp plugin
 * Pure TypeScript implementation - no platform detection needed
 */

import { ElectrumTcp } from "../../capacitor-electrum-tcp/src/index";
import { bech32 } from "bech32";
import { sha256 } from "@noble/hashes/sha256";

interface Pending {
  resolve: (v: any) => void;
  reject: (e: any) => void;
}

export class DirectElectrumClient {
  private id: string;       // Unique per-instance — native plugin connection handle
  private coinKey: string;  // "btc" | "itc" — used for logging only
  private host: string;
  private port: number;
  private tls: boolean;
  private buffer = "";
  private requestId = 0;
  private pending = new Map<number, Pending>();
  private connected = false;

  // Intelligent reconnect state
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 1000; // Start at 1 second
  private maxReconnectDelay = 30000; // Cap at 30 seconds
  private reconnectTimer: any = null;
  private isReconnecting = false;
  private shouldReconnect = true; // Enable auto-reconnect by default

  constructor(coinKey: string, host: string, port = 50002, tls = true) {
    // Unique ID prevents old client instances from reacting to events
    // destined for newer connections that share the same coin
    this.id = `${coinKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.coinKey = coinKey;
    this.host = host;
    this.port = port;
    this.tls = tls;

    // Listen for incoming data from this connection
    // Swift sends the raw TCP chunk (including \n delimiters) — do NOT add
    // another \n here or each partial chunk of a large response gets forced
    // into a parse attempt before the full JSON has been assembled
    ElectrumTcp.addListener("data", ({ id, data }) => {
      if (id !== this.id) return;
      this.processIncoming(data);
    });

    // Listen for errors
    ElectrumTcp.addListener("error", ({ id, message }) => {
      if (id !== this.id) return;
      console.error(`❌ ElectrumX error [${this.coinKey}]:`, message);

      // Reject all pending requests
      for (const [reqId, pending] of this.pending.entries()) {
        pending.reject(new Error(message));
        this.pending.delete(reqId);
      }

      // Trigger intelligent reconnect
      this.handleDisconnect("error");
    });

    // Listen for connection close
    ElectrumTcp.addListener("close", ({ id }) => {
      if (id !== this.id) return;
      console.log(`🔌 ElectrumX connection closed [${this.coinKey}]`);
      this.connected = false;

      // Reject all pending requests
      for (const [reqId, pending] of this.pending.entries()) {
        pending.reject(new Error("Connection closed"));
        this.pending.delete(reqId);
      }

      // Trigger intelligent reconnect
      this.handleDisconnect("close");
    });
  }

  /**
   * Handle disconnect with intelligent exponential backoff reconnect
   */
  private handleDisconnect(reason: "error" | "close") {
    if (!this.shouldReconnect || this.isReconnecting) {
      return;
    }

    // Clear any existing reconnect timer
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Check if we've exceeded max attempts
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error(
        `❌ Max reconnect attempts (${this.maxReconnectAttempts}) reached for [${this.coinKey}]`,
      );
      return;
    }

    this.isReconnecting = true;
    this.reconnectAttempts++;

    // Calculate delay with exponential backoff: 1s, 2s, 4s, 8s, 16s, 30s (capped)
    const delay = Math.min(
      this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1),
      this.maxReconnectDelay,
    );

    console.log(
      `🔄 ElectrumX [${this.coinKey}] reconnecting in ${(delay / 1000).toFixed(1)}s (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`,
    );

    this.reconnectTimer = setTimeout(async () => {
      try {
        await this.connect();

        // Success! Reset reconnect state
        this.reconnectAttempts = 0;
        this.isReconnecting = false;
        console.log(`✅ ElectrumX [${this.coinKey}] reconnected successfully!`);
      } catch (error) {
        console.error(`❌ ElectrumX [${this.coinKey}] reconnect failed:`, error);
        this.isReconnecting = false;

        // Try again (handleDisconnect will be called via error listener)
      }
    }, delay);
  }

  /**
   * Manually disable auto-reconnect (useful for intentional disconnects)
   */
  public disableAutoReconnect() {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * Re-enable auto-reconnect
   */
  public enableAutoReconnect() {
    this.shouldReconnect = true;
  }

  /**
   * Get connection status
   */
  public isConnected(): boolean {
    return this.connected;
  }

  /**
   * Get reconnect status
   */
  public getReconnectStatus(): {
    isReconnecting: boolean;
    attempts: number;
    maxAttempts: number;
  } {
    return {
      isReconnecting: this.isReconnecting,
      attempts: this.reconnectAttempts,
      maxAttempts: this.maxReconnectAttempts,
    };
  }

  async connect() {
    try {
      await ElectrumTcp.connect({
        id: this.id,
        host: this.host,
        port: this.port,
        tls: this.tls,
      });
      this.connected = true;

      // Reset reconnect state on successful connection
      this.reconnectAttempts = 0;
      this.isReconnecting = false;

      console.log(
        `✅ ElectrumX connected [${this.coinKey}]: ${this.host}:${this.port}${this.tls ? " (TLS)" : ""}`,
      );
    } catch (error) {
      this.connected = false;
      console.error(`❌ ElectrumX connection failed [${this.coinKey}]:`, error);
      throw error;
    }
  }

  /**
   * Disconnect and optionally disable auto-reconnect
   */
  async disconnect(permanent = false) {
    if (permanent) {
      this.disableAutoReconnect();
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      await ElectrumTcp.close({ id: this.id });
      this.connected = false;
      console.log(`🔌 ElectrumX disconnected [${this.coinKey}]`);
    } catch (error) {
      console.error(`❌ Error disconnecting [${this.coinKey}]:`, error);
    }
  }

  private processIncoming(chunk: string) {
    this.buffer += chunk;
    const parts = this.buffer.split("\n");
    this.buffer = parts.pop() || "";

    for (const line of parts) {
      if (!line.trim()) continue;

      try {
        const parsed = JSON.parse(line);
        const p = this.pending.get(parsed.id);
        if (!p) continue;

        this.pending.delete(parsed.id);

        if (parsed.error) {
          p.reject(
            new Error(parsed.error.message || "Unknown ElectrumX error"),
          );
        } else {
          p.resolve(parsed.result);
        }
      } catch (e) {
        console.error("ElectrumX JSON parse error:", line, e);
      }
    }
  }

  private send(method: string, params: any[] = []): Promise<any> {
    if (!this.connected) {
      return Promise.reject(new Error("Not connected to ElectrumX"));
    }

    const id = ++this.requestId;
    const json = JSON.stringify({ id, method, params }) + "\n";

    const p = new Promise<any>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });

      // Timeout after 30 seconds
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Request timeout: ${method}`));
        }
      }, 30000);
    });

    ElectrumTcp.send({ id: this.id, data: json }).catch((err) => {
      const pending = this.pending.get(id);
      if (pending) {
        pending.reject(err);
        this.pending.delete(id);
      }
    });

    return p;
  }

  /**
   * Convert Bitcoin/Interchained address to ElectrumX scripthash
   */
  private addressToScripthash(address: string): string {
    try {
      const decoded = bech32.decode(address);
      const words = decoded.words;
      const data = bech32.fromWords(words.slice(1));

      // Build scriptPubKey for P2WPKH (OP_0 + 20-byte pubkey hash)
      const scriptPubKey = new Uint8Array(22);
      scriptPubKey[0] = 0x00; // OP_0
      scriptPubKey[1] = 0x14; // Push 20 bytes
      scriptPubKey.set(data, 2);

      // Single SHA256 and reverse (ElectrumX standard)
      const hash = sha256(scriptPubKey);
      const reversed = new Uint8Array(hash).reverse();

      return Array.from(reversed)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch (error) {
      throw new Error(
        `Failed to convert address to scripthash: ${error.message}`,
      );
    }
  }

  // ================================================================
  // ElectrumX API Methods
  // ================================================================

  /**
   * Get balance for an address
   * Returns balance in BTC/ITC (not satoshis)
   */
  async getBalance(
    addr: string,
  ): Promise<{ confirmed: number; unconfirmed: number }> {
    const scripthash = this.addressToScripthash(addr);
    console.log(`🔍 ElectrumX Query [${this.coinKey}]:`);
    console.log(`   Address: ${addr}`);
    console.log(`   Scripthash: ${scripthash}`);

    const result = await this.send("blockchain.scripthash.get_balance", [
      scripthash,
    ]);

    console.log(`📦 ElectrumX Response [${this.coinKey}]:`, JSON.stringify(result));
    console.log(
      `   Raw confirmed: ${result.confirmed} (${typeof result.confirmed})`,
    );
    console.log(
      `   Raw unconfirmed: ${result.unconfirmed} (${typeof result.unconfirmed})`,
    );

    return {
      confirmed: result.confirmed / 1e8,
      unconfirmed: result.unconfirmed / 1e8,
    };
  }

  /**
   * Get transaction history for an address
   */
  async getHistory(addr: string): Promise<any[]> {
    const scripthash = this.addressToScripthash(addr);
    return this.send("blockchain.scripthash.get_history", [scripthash]);
  }

  /**
   * List unspent outputs for an address
   */
  async listUnspent(addr: string): Promise<any[]> {
    const scripthash = this.addressToScripthash(addr);
    return this.send("blockchain.scripthash.listunspent", [scripthash]);
  }

  /**
   * Broadcast a signed transaction
   * @param rawTx - Hex-encoded transaction
   * @returns Transaction ID
   */
  async broadcastTransaction(rawTx: string): Promise<string> {
    console.log("📡 [ElectrumClient] broadcastTransaction called");
    console.log("📡 [ElectrumClient] ID:", this.coinKey);
    console.log(
      "📡 [ElectrumClient] Server:",
      `${this.host}:${this.port}${this.tls ? " (TLS)" : ""}`,
    );
    console.log("📡 [ElectrumClient] Raw TX length:", rawTx.length);
    console.log(
      "📡 [ElectrumClient] Raw TX (first 100):",
      rawTx.substring(0, 100),
    );

    const txid = await this.send("blockchain.transaction.broadcast", [rawTx]);

    console.log("📡 [ElectrumClient] ✅ Broadcast response TXID:", txid);
    return txid;
  }

  /**
   * Get transaction details
   */
  async getTransaction(txid: string, verbose = false): Promise<any> {
    return this.send("blockchain.transaction.get", [txid, verbose]);
  }

  /**
   * Estimate network fee (in BTC/ITC per KB)
   */
  async estimateFee(blocks: number): Promise<number> {
    const result = await this.send("blockchain.estimatefee", [blocks]);
    return result;
  }

  /**
   * Subscribe to address notifications
   */
  async subscribeAddress(addr: string): Promise<void> {
    const scripthash = this.addressToScripthash(addr);
    await this.send("blockchain.scripthash.subscribe", [scripthash]);
  }

  /**
   * Get server version
   */
  async getServerVersion(): Promise<any> {
    return this.send("server.version", ["Elara Wallet", "1.4"]);
  }

  /**
   * Ping server to keep connection alive
   */
  async ping(): Promise<void> {
    await this.send("server.ping", []);
  }

  /**
   * Close the connection
   */
  async close() {
    this.connected = false;
    await ElectrumTcp.close({ id: this.id });
    console.log(`🔌 ElectrumX disconnected [${this.coinKey}]`);
  }
}

// ================================================================
// Multi-Coin Connection Manager
// ================================================================

export class ElectrumConnectionManager {
  private static instance: ElectrumConnectionManager;
  private clients = new Map<"btc" | "itc", DirectElectrumClient>();
  // Per-coin lock: prevents concurrent getClient() calls from each
  // spinning up their own client simultaneously
  private connecting = new Map<"btc" | "itc", Promise<DirectElectrumClient>>();

  // Multiple servers per coin with automatic fallback rotation
  private serverPools = {
    btc: [
      { host: "electrum.blockstream.info", port: 50002, tls: true },
      { host: "electrum.emzy.de", port: 50002, tls: true },
      { host: "fortress.qtornado.com", port: 443, tls: true },
      { host: "bitcoin.aranguren.org", port: 50002, tls: true },
    ],
    itc: [
      { host: "seed.interchained.org", port: 50002, tls: true },
      { host: "seed.interchained.org", port: 50001, tls: false },
      { host: "rx.interchained.org", port: 50002, tls: true },
      { host: "rx.interchained.org", port: 50001, tls: false },
    ],
  };

  static getInstance() {
    if (!this.instance) {
      this.instance = new ElectrumConnectionManager();
    }
    return this.instance;
  }

  /**
   * Get client for a specific coin with automatic fallback rotation
   * Auto-creates and connects if doesn't exist
   * Tries each server in order until one connects
   */
  async getClient(coin: "BTC" | "ITC"): Promise<DirectElectrumClient> {
    const key = coin.toLowerCase() as "btc" | "itc";

    // Check if existing client is still connected — fast path, no lock needed
    const existing = this.clients.get(key);
    if (existing && existing.isConnected()) {
      return existing;
    }

    // If another concurrent caller is already connecting, share that promise
    // instead of creating a second competing client
    const inflight = this.connecting.get(key);
    if (inflight) {
      console.log(`⏳ ${coin} connection already in progress — awaiting it...`);
      return inflight;
    }

    // Create the connection promise and register it as the active lock
    const promise = this._doConnect(coin, key);
    this.connecting.set(key, promise);

    try {
      const client = await promise;
      return client;
    } finally {
      // Release the lock regardless of success or failure
      this.connecting.delete(key);
    }
  }

  private async _doConnect(
    coin: "BTC" | "ITC",
    key: "btc" | "itc",
  ): Promise<DirectElectrumClient> {
    // Permanently destroy the old disconnected client before creating a new one
    const stale = this.clients.get(key);
    if (stale && !stale.isConnected()) {
      console.log(`⚠️ ${coin} client disconnected — destroying stale client`);
      stale.disconnect(true).catch(() => {});
      this.clients.delete(key);
    }

    const servers = this.serverPools[key];
    let lastError: Error | null = null;

    // Try each server in rotation until one connects
    for (let i = 0; i < servers.length; i++) {
      const s = servers[i];
      console.log(
        `🔄 Trying ${coin} server ${i + 1}/${servers.length}: ${s.host}:${s.port}...`,
      );

      try {
        const client = new DirectElectrumClient(key, s.host, s.port, s.tls);
        await client.connect();

        console.log(`✅ Connected to ${coin} via ${s.host}:${s.port}`);
        this.clients.set(key, client);
        return client;
      } catch (error) {
        lastError = error as Error;
        console.log(
          `❌ Failed to connect to ${s.host}:${s.port} - ${error.message}`,
        );
        if (i < servers.length - 1) {
          console.log(`   Trying next server...`);
        }
      }
    }

    throw new Error(
      `Failed to connect to any ${coin} ElectrumX server. Last error: ${lastError?.message || "Unknown"}`,
    );
  }

  /**
   * Connect to all configured servers
   */
  async connectAll() {
    await Promise.all([this.getClient("BTC"), this.getClient("ITC")]);
    console.log("✅ All ElectrumX connections established");
  }

  /**
   * Disconnect from all servers
   */
  async disconnectAll() {
    await Promise.all(Array.from(this.clients.values()).map((c) => c.close()));
    this.clients.clear();
    console.log("🔌 All ElectrumX connections closed");
  }

  /**
   * Reconnect to a coin's ElectrumX server
   * Useful for recovering from connection failures
   */
  async reconnect(coin: "BTC" | "ITC"): Promise<DirectElectrumClient> {
    const key = coin.toLowerCase() as "btc" | "itc";
    console.log(`🔄 Reconnecting to ${coin} ElectrumX...`);

    // Close existing connection if any
    const existing = this.clients.get(key);
    if (existing) {
      try {
        await existing.close();
      } catch (e) {
        console.log(`   Ignoring close error:`, e);
      }
      this.clients.delete(key);
    }

    // Create new connection with automatic fallback
    return await this.getClient(coin);
  }

  /**
   * Update server pool priority (move a server to the front)
   * Useful for remembering which server worked last time
   */
  prioritizeServer(coin: "BTC" | "ITC", host: string, port: number) {
    const key = coin.toLowerCase() as "btc" | "itc";
    const pool = this.serverPools[key];

    // Find and move matching server to front
    const index = pool.findIndex((s) => s.host === host && s.port === port);
    if (index > 0) {
      const [server] = pool.splice(index, 1);
      pool.unshift(server);
      console.log(`📌 Prioritized ${host}:${port} for ${coin}`);
    }
  }

  /**
   * Add custom server to the pool
   */
  addCustomServer(
    coin: "BTC" | "ITC",
    host: string,
    port: number,
    tls: boolean,
  ) {
    const key = coin.toLowerCase() as "btc" | "itc";
    this.serverPools[key].unshift({ host, port, tls });
    console.log(`➕ Added custom ${coin} server: ${host}:${port}`);
  }

  /**
   * Check if connected to a specific coin
   */
  isConnected(coin: "BTC" | "ITC"): boolean {
    const key = coin.toLowerCase() as "btc" | "itc";
    return this.clients.has(key);
  }
}
