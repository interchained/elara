// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Dex-Trade API Service
 * Fetches real-time ITC trading data including 24h price change
 * API: https://api.dex-trade.com/v1/public/ticker?pair=ITCUSDT
 */

export interface DexTradeTicker {
  status: boolean;
  data: {
    id: number;
    pair: string;
    last: string;          // Current price
    open: number;
    close: number;
    high: string;          // 24h high
    low: string;           // 24h low
    volume_24H: string;
    min_trade: string;
    percent_сhange: number; // Note: Cyrillic 'с' in API response
  };
}

export class DexTradeService {
  private static readonly API_URL = 'https://api.dex-trade.com/v1/public/ticker';
  private static readonly CACHE_KEY = 'elara_dextrade_itc';
  private static readonly CACHE_DURATION = 60 * 1000; // 1 minute cache

  /**
   * Get ITC ticker data from Dex-Trade
   */
  static async getITCTicker(): Promise<DexTradeTicker | null> {
    try {
      // Check cache first
      const cached = this.getCached();
      if (cached) {
        console.log('✅ Using cached dex-trade ITC data');
        return cached;
      }

      // Fetch from API
      console.log('🌐 Fetching ITC ticker from dex-trade...');
      const response = await fetch(`${this.API_URL}?pair=ITCUSDT`);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data: DexTradeTicker = await response.json();
      
      if (!data.status || !data.data) {
        throw new Error('Invalid response from dex-trade');
      }

      // Cache the data
      this.cache(data);
      console.log('✅ ITC ticker fetched:', {
        price: data.data.last,
        change24h: data.data.percent_сhange,
        high: data.data.high,
        low: data.data.low
      });
      
      return data;
    } catch (error) {
      console.error('❌ Failed to fetch dex-trade ITC ticker:', error);
      
      // Try to return stale cache as fallback
      const stale = this.getCached(true);
      if (stale) {
        console.log('⚠️ Using stale cached dex-trade data as fallback');
        return stale;
      }

      return null;
    }
  }

  /**
   * Calculate 24h change percentage from high/low/last
   * Formula: ((last - low) / low) * 100
   */
  static calculate24hChange(ticker: DexTradeTicker): number {
    const last = parseFloat(ticker.data.last);
    const low = parseFloat(ticker.data.low);
    const high = parseFloat(ticker.data.high);

    if (low === 0) {
      // Fallback to using the API's percent_change
      return ticker.data.percent_сhange;
    }

    // Calculate percentage gain from 24h low to current price
    const changePercent = ((last - low) / low) * 100;
    
    console.log('📊 ITC 24h change calculation:', {
      last,
      low,
      high,
      calculatedChange: changePercent.toFixed(2) + '%',
      apiChange: ticker.data.percent_сhange + '%'
    });

    return changePercent;
  }

  /**
   * Get ITC price in USD
   */
  static getITCPrice(ticker: DexTradeTicker): number {
    return parseFloat(ticker.data.last);
  }

  /**
   * Get cached ticker if still valid
   */
  private static getCached(allowStale = false): DexTradeTicker | null {
    try {
      const cached = localStorage.getItem(this.CACHE_KEY);
      if (!cached) return null;

      const data = JSON.parse(cached);
      const age = Date.now() - data.timestamp;

      if (allowStale || age < this.CACHE_DURATION) {
        return data.ticker;
      }

      return null;
    } catch (error) {
      console.error('Failed to read cached dex-trade data:', error);
      return null;
    }
  }

  /**
   * Cache ticker data
   */
  private static cache(ticker: DexTradeTicker): void {
    try {
      localStorage.setItem(this.CACHE_KEY, JSON.stringify({
        ticker,
        timestamp: Date.now()
      }));
    } catch (error) {
      console.error('Failed to cache dex-trade data:', error);
    }
  }

  /**
   * Clear cached data
   */
  static clearCache(): void {
    localStorage.removeItem(this.CACHE_KEY);
    console.log('🗑️ Dex-trade cache cleared');
  }
}
