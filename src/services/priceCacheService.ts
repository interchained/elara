// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { PriceService } from './priceService';
import { NotificationService } from './notificationService';

export interface PriceData {
  price: number;
  change24h: number;
  high24h?: number;
  low24h?: number;
  volume24h?: number;
  timestamp: number;
  source: 'api' | 'cache';
}

type PriceUpdateCallback = (symbol: string, data: PriceData) => void;

class PriceCacheService {
  private cache: Map<string, PriceData> = new Map();
  private callbacks: Set<PriceUpdateCallback> = new Set();
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  
  private readonly POLL_INTERVAL = 60000;
  
  private readonly FALLBACKS: Record<string, number> = {
    'BTC': 96000,
    'ITC': 0.01
  };

  constructor() {
    this.loadFromLocalStorage();
    this.initPromise = this.initialize();
  }

  private async initialize(): Promise<void> {
    if (this.initialized) return;
    
    await Promise.all([
      this.fetchBTCPrice(),
      this.fetchITCPrice()
    ]);
    
    this.startPolling();
    
    this.initialized = true;
  }

  private startPolling(): void {
    if (this.pollTimer) return;
    
    this.pollTimer = setInterval(async () => {
      await Promise.all([
        this.fetchBTCPrice(),
        this.fetchITCPrice()
      ]);
    }, this.POLL_INTERVAL);
  }

  async ensureInitialized(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  getPrice(symbol: 'BTC' | 'ITC'): number {
    const cached = this.cache.get(symbol);
    if (cached && cached.price > 0) {
      return cached.price;
    }
    
    return this.FALLBACKS[symbol];
  }

  getPriceData(symbol: 'BTC' | 'ITC'): PriceData {
    const cached = this.cache.get(symbol);
    if (cached && cached.price > 0) {
      return cached;
    }
    
    return {
      price: this.FALLBACKS[symbol],
      change24h: 0,
      timestamp: Date.now(),
      source: 'cache'
    };
  }

  onPriceUpdate(callback: PriceUpdateCallback): () => void {
    this.callbacks.add(callback);
    
    this.cache.forEach((data, symbol) => {
      callback(symbol, data);
    });
    
    return () => {
      this.callbacks.delete(callback);
    };
  }

  private async fetchBTCPrice(): Promise<void> {
    try {
      const btcData = await PriceService.getBTCPriceData();
      if (btcData && btcData.price > 0) {
        this.updatePrice('BTC', {
          price: btcData.price,
          change24h: btcData.change24h,
          high24h: btcData.high24h,
          low24h: btcData.low24h,
          volume24h: btcData.volume24h,
          timestamp: Date.now(),
          source: 'api'
        });
      }
    } catch (error) {
      console.error('❌ BTC price fetch failed:', error?.message || error);
    }
  }

  private async fetchITCPrice(): Promise<void> {
    try {
      const itcData = await PriceService.getITCPriceWithChange();
      if (itcData && itcData.price > 0) {
        this.updatePrice('ITC', {
          price: itcData.price,
          change24h: itcData.change24h,
          high24h: itcData.high24h,
          low24h: itcData.low24h,
          volume24h: itcData.volume24h,
          timestamp: Date.now(),
          source: 'api'
        });
      }
    } catch (error) {
      console.error('❌ ITC price fetch failed:', error?.message || error);
    }
  }

  private updatePrice(symbol: string, data: PriceData): void {
    this.cache.set(symbol, data);
    this.saveToLocalStorage();

    if (symbol === 'BTC' || symbol === 'ITC') {
      try {
        NotificationService.checkPriceAlerts(symbol, data.price);
      } catch (e) {
        // notification check error
      }
    }
    
    this.callbacks.forEach(callback => {
      try {
        callback(symbol, data);
      } catch (error) {
        // callback error
      }
    });
  }

  private loadFromLocalStorage(): void {
    try {
      const stored = localStorage.getItem('elara_price_cache');
      if (stored) {
        const data = JSON.parse(stored);
        Object.entries(data).forEach(([symbol, priceData]) => {
          this.cache.set(symbol, priceData as PriceData);
        });
      }
    } catch (error) {
      // Failed to load price cache
    }
  }

  private saveToLocalStorage(): void {
    try {
      const data: Record<string, PriceData> = {};
      this.cache.forEach((value, key) => {
        data[key] = value;
      });
      localStorage.setItem('elara_price_cache', JSON.stringify(data));
    } catch (error) {
      // Failed to save price cache
    }
  }

  async refresh(): Promise<void> {
    await Promise.all([
      this.fetchBTCPrice(),
      this.fetchITCPrice()
    ]);
  }

  destroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.callbacks.clear();
  }
}

export const priceCacheService = new PriceCacheService();
