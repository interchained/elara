// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
export interface VWAPData {
  symbol: string;
  price: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  change24h: number;
  timestamp: number;
}

export interface HistoricalVWAP {
  timestamp: number;
  price: number;
}

type VWAPCallback = (data: VWAPData) => void;
type HistoricalCallback = (symbol: string, history: HistoricalVWAP[]) => void;

class WebSocketService {
  private socket: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 3000;
  private isConnecting = false;
  
  private vwapCallbacks: VWAPCallback[] = [];
  private historicalCallbacks: HistoricalCallback[] = [];
  
  private historicalData: Map<string, HistoricalVWAP[]> = new Map();
  private currentVWAP: Map<string, VWAPData> = new Map();
  private maxHistoryLength = 100;

  constructor() {
    this.connect();
  }

  private connect() {
    if (this.isConnecting || (this.socket && this.socket.readyState === WebSocket.OPEN)) {
      return;
    }

    this.isConnecting = true;
    console.log('🔌 Connecting to Interchained WebSocket...');

    try {
      this.socket = new WebSocket('wss://ix-api.interchained.org/ws/news');

      this.socket.onopen = () => {
        console.log('✅ WebSocket connected to Interchained');
        this.isConnecting = false;
        this.reconnectAttempts = 0;

        // Subscribe to BTC/USDT and ITC/USDT channels
        this.subscribe('BTC/USDT');
        this.subscribe('ITC/USDT');
      };

      this.socket.onmessage = (event) => {
        try {
          console.log('📨 WebSocket raw message:', event.data);
          const data = JSON.parse(event.data);
          console.log('📨 WebSocket parsed:', data);
          this.handleMessage(data);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error, event.data);
        }
      };

      this.socket.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.isConnecting = false;
      };

      this.socket.onclose = () => {
        console.log('WebSocket disconnected');
        this.isConnecting = false;
        this.socket = null;
        this.scheduleReconnect();
      };
    } catch (error) {
      console.error('Failed to create WebSocket:', error);
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  private subscribe(channel: string) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      // Subscribe to live price updates
      this.socket.send(JSON.stringify({
        type: 'subscribe',
        channel: channel
      }));
      console.log(`📡 Subscribed to ${channel}`);
    }
  }

  private cacheVWAPInSW(symbol: string, price: number, timestamp: number) {
    // Send to service worker for caching
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CACHE_VWAP',
        symbol,
        price,
        timestamp
      });
    }
  }

  private handleMessage(data: any) {
    console.log('🔍 Handling message type:', data.type || 'unknown', data);
    
    // Handle different message types
    if (data.type === 'vwap' || data.type === 'price' || data.type === 'ticker' || data.type === 'update' || data.pair || data.symbol) {
      const vwapData: VWAPData = {
        symbol: data.symbol || data.pair || data.s,
        price: parseFloat(data.price || data.vwap || data.last || data.c || 0),
        volume24h: parseFloat(data.volume24h || data.volume || data.v || 0),
        high24h: parseFloat(data.high24h || data.high || data.h || 0),
        low24h: parseFloat(data.low24h || data.low || data.l || 0),
        change24h: parseFloat(data.change24h || data.change || data.p || 0),
        timestamp: data.timestamp || data.time || data.E || Date.now()
      };

      if (vwapData.price > 0 && vwapData.symbol) {
        console.log('✅ VWAP data processed:', vwapData.symbol, '$' + vwapData.price);
        
        // Store current VWAP
        this.currentVWAP.set(vwapData.symbol, vwapData);
        
        // Store in history
        this.addToHistory(vwapData.symbol, {
          timestamp: vwapData.timestamp,
          price: vwapData.price
        });

        // Cache in service worker
        this.cacheVWAPInSW(vwapData.symbol, vwapData.price, vwapData.timestamp);

        // Notify subscribers
        this.vwapCallbacks.forEach(callback => callback(vwapData));
      }
    } else if (data.type === 'history' || data.type === 'historical' || data.type === 'candles') {
      // Handle historical data
      const symbol = data.symbol || data.pair;
      const history: HistoricalVWAP[] = (data.history || data.data || data.candles || []).map((item: any) => ({
        timestamp: item.timestamp || item.time || item.t,
        price: parseFloat(item.price || item.vwap || item.close || item.c)
      }));

      if (history.length > 0 && symbol) {
        console.log('✅ Historical data processed:', symbol, history.length, 'points');
        this.historicalData.set(symbol, history);
        this.historicalCallbacks.forEach(callback => callback(symbol, history));
      }
    } else if (data.type === 'subscribed' || data.type === 'subscription') {
      console.log('✅ Subscription confirmed:', data);
    } else if (data.type === 'welcome') {
      console.log('✅ WebSocket Welcome:', data.message);
      console.log('📡 Available symbols:', data.symbols?.join(', '));
      console.log('⏱️ Update intervals:', data.intervals);
    } else if (data.type === 'error') {
      console.error('❌ WebSocket error message:', data);
    } else {
      console.log('⚠️ Unknown message format:', data);
    }
  }

  private addToHistory(symbol: string, point: HistoricalVWAP) {
    if (!this.historicalData.has(symbol)) {
      this.historicalData.set(symbol, []);
    }

    const history = this.historicalData.get(symbol)!;
    history.push(point);

    // Keep only the last N points
    if (history.length > this.maxHistoryLength) {
      history.shift();
    }

    // Notify historical callbacks
    this.historicalCallbacks.forEach(callback => callback(symbol, [...history]));
  }

  private scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('❌ Max reconnection attempts reached');
      return;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts - 1);
    
    console.log(`🔄 Reconnecting in ${delay / 1000}s (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, delay);
  }

  public onVWAPUpdate(callback: VWAPCallback): () => void {
    this.vwapCallbacks.push(callback);
    
    // Return unsubscribe function
    return () => {
      const index = this.vwapCallbacks.indexOf(callback);
      if (index > -1) {
        this.vwapCallbacks.splice(index, 1);
      }
    };
  }

  public onHistoricalUpdate(callback: HistoricalCallback): () => void {
    this.historicalCallbacks.push(callback);
    
    // Send existing historical data
    this.historicalData.forEach((history, symbol) => {
      callback(symbol, [...history]);
    });
    
    // Return unsubscribe function
    return () => {
      const index = this.historicalCallbacks.indexOf(callback);
      if (index > -1) {
        this.historicalCallbacks.splice(index, 1);
      }
    };
  }

  public getHistoricalData(symbol: string): HistoricalVWAP[] {
    return this.historicalData.get(symbol) || [];
  }

  public getCurrentVWAP(symbol: string): VWAPData | null {
    return this.currentVWAP.get(symbol) || null;
  }

  public disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }

    this.vwapCallbacks = [];
    this.historicalCallbacks = [];
  }

  public isConnected(): boolean {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN;
  }
}

// Singleton instance
export const websocketService = new WebSocketService();
