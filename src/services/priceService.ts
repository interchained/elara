// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
export interface PriceData {
  price: number;
  sources: {
    [exchange: string]: [number, number];
  };
  timestamp: number;
}

interface VWAPExchangeData {
  exchange?: string;
  name?: string;
  pair?: string;
  symbol?: string;
  vwap?: number;
  price?: number;
  last_price?: number;
  volume_24h?: number;
  volume?: number;
  [key: string]: unknown;
}

export class PriceService {
  private static readonly ITC_VWAP_API = 'https://ix-api.interchained.org/api/market/vwap';
  private static readonly ITC_DEXTRADE_TICKER = 'https://api.dex-trade.com/v1/public/ticker?pair=ITCUSDT';
  private static readonly BTC_TICKER_API = 'https://ix-api.interchained.org/api/news/ticker/btc';
  private static readonly CACHE_DURATION = 60000;
  private static readonly GAMEXCHANGE_BTC_API = 'https://app.gamexchange.org/load_btc_stats.php';
  private static readonly BTC_CIRCULATING_SUPPLY = 19_850_000; // fallback only
  private static btcSupplyCache: { value: number; timestamp: number } = { value: 19_850_000, timestamp: 0 };

  static async getBTCCirculatingSupply(): Promise<number> {
    const now = Date.now();
    if (now - PriceService.btcSupplyCache.timestamp < 3_600_000) {
      return PriceService.btcSupplyCache.value;
    }
    try {
      const res = await fetch(PriceService.GAMEXCHANGE_BTC_API, { headers: { 'Accept': 'application/json' } });
      const json = await res.json();
      const supply = parseFloat(String(json.circulating).replace(/,/g, ''));
      if (supply > 0) {
        PriceService.btcSupplyCache = { value: supply, timestamp: now };
        return supply;
      }
    } catch { /* fall through to cached/fallback */ }
    return PriceService.btcSupplyCache.value;
  }
  
  private static itcCache: {
    data: { price: number; change24h: number; high24h: number; low24h: number; volume24h: number; sources: Record<string, [number, number]> } | null;
    timestamp: number;
  } = { data: null, timestamp: 0 };

  private static btcCache: {
    data: { price: number; change24h: number; high24h: number; low24h: number; volume24h: number } | null;
    timestamp: number;
  } = { data: null, timestamp: 0 };

  static async getITCPrice(): Promise<number> {
    const data = await this.getITCPriceWithChange();
    return data ? data.price : 0.01;
  }

  static async getITCPriceData(): Promise<PriceData | null> {
    const data = await this.getITCPriceWithChange();
    if (!data) return null;
    return {
      price: data.price,
      sources: data.sources,
      timestamp: Date.now()
    };
  }

  static async getITCPriceWithChange(): Promise<{
    price: number;
    change24h: number;
    high24h: number;
    low24h: number;
    volume24h: number;
    sources: Record<string, [number, number]>;
  } | null> {
    const now = Date.now();
    if (this.itcCache.data && (now - this.itcCache.timestamp) < this.CACHE_DURATION) {
      return this.itcCache.data;
    }

    try {
      const [vwapResponse, tickerResponse] = await Promise.all([
        fetch(this.ITC_VWAP_API),
        fetch(this.ITC_DEXTRADE_TICKER)
      ]);

      let calculatedVWAP = 0;
      let totalVolume = 0;
      const sources: Record<string, [number, number]> = {};

      if (vwapResponse.ok) {
        const apiData = await vwapResponse.json();

        const exchanges: VWAPExchangeData[] = Array.isArray(apiData)
          ? apiData
          : Object.values(apiData);

        for (const exchange of exchanges) {
          const pair = exchange.pair || exchange.symbol || '';
          const volume = parseFloat(String(exchange.volume_24h || exchange.volume || 0));
          const vwap = parseFloat(String(exchange.vwap || exchange.price || exchange.last_price || 0));

          if (pair.includes('ITC/USDT') && volume > 0 && vwap > 0) {
            const exchangeName = exchange.exchange || exchange.name || 'Unknown';
            totalVolume += volume;
            sources[exchangeName] = [vwap, volume];
          }
        }

        if (totalVolume > 0) {
          let weightedSum = 0;
          for (const [vwap, vol] of Object.values(sources)) {
            weightedSum += vwap * vol;
          }
          calculatedVWAP = weightedSum / totalVolume;
        }
      }

      let change24h = 0;
      let high24h = 0;
      let low24h = 0;
      let dexTradeVolume = 0;

      if (tickerResponse.ok) {
        const tickerData = await tickerResponse.json();
        if (tickerData?.status && tickerData?.data) {
          change24h = parseFloat(tickerData.data.percent_сhange || '0');
          high24h = parseFloat(tickerData.data.high || '0');
          low24h = parseFloat(tickerData.data.low || '0');
          dexTradeVolume = parseFloat(tickerData.data.volume_24H || '0');

          if (calculatedVWAP <= 0) {
            calculatedVWAP = parseFloat(tickerData.data.last || '0');
          }
        }
      }

      if (calculatedVWAP <= 0) return this.itcCache.data;

      const result = {
        price: calculatedVWAP,
        change24h,
        high24h,
        low24h,
        volume24h: totalVolume > 0 ? totalVolume : dexTradeVolume,
        sources
      };

      this.itcCache = { data: result, timestamp: now };
      return result;
    } catch (error) {
      return this.itcCache.data;
    }
  }

  static async getBTCPrice(): Promise<number> {
    const data = await this.getBTCPriceData();
    return data ? data.price : 96000;
  }

  static async getBTCPriceData(): Promise<{
    price: number;
    high24h: number;
    low24h: number;
    volume24h: number;
    change24h: number;
    change1h: number;
    change7d: number;
    marketCap: number;
    circulating: number;
    maxSupply: number;
    ath: number;
    source: string;
    timestamp: number;
  } | null> {
    const now = Date.now();
    PriceService.getBTCCirculatingSupply(); // refresh supply cache (non-blocking)
    if (this.btcCache.data && (now - this.btcCache.timestamp) < this.CACHE_DURATION) {
      return {
        ...this.btcCache.data,
        change1h: 0,
        change7d: 0,
        marketCap: this.btcCache.data.price * PriceService.btcSupplyCache.value,
        circulating: PriceService.btcSupplyCache.value,
        maxSupply: 21000000,
        ath: 0,
        source: 'Interchained',
        timestamp: this.btcCache.timestamp
      };
    }

    try {
      const response = await fetch(this.BTC_TICKER_API, {
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) throw new Error('BTC ticker API failed');

      const json = await response.json();

      if (!json.success || !json.data) throw new Error('Invalid BTC ticker response');

      const d = json.data;

      const result = {
        price: parseFloat(d.vwap) || parseFloat(d.median_price) || 0,
        high24h: parseFloat(d.high_24h) || 0,
        low24h: parseFloat(d.low_24h) || 0,
        volume24h: parseFloat(d.volume_24h) || parseFloat(d.total_volume) || 0,
        change24h: parseFloat(d.change_24h) || 0,
        change1h: 0,
        change7d: 0,
        get marketCap() { return this.price * PriceService.btcSupplyCache.value; },
        circulating: PriceService.btcSupplyCache.value,
        maxSupply: 21000000,
        ath: 0,
        source: 'Interchained',
        timestamp: now
      };

      this.btcCache = {
        data: { price: result.price, change24h: result.change24h, high24h: result.high24h, low24h: result.low24h, volume24h: result.volume24h },
        timestamp: now
      };

      return result;
    } catch (error) {
      return this.btcCache.data ? {
        ...this.btcCache.data,
        change1h: 0,
        change7d: 0,
        marketCap: this.btcCache.data ? this.btcCache.data.price * PriceService.btcSupplyCache.value : 0,
        circulating: PriceService.btcSupplyCache.value,
        maxSupply: 21000000,
        ath: 0,
        source: 'Interchained',
        timestamp: this.btcCache.timestamp
      } : null;
    }
  }

  static calculateVWAP(sources: { [exchange: string]: [number, number] }): number {
    let totalVolume = 0;
    let weightedSum = 0;

    for (const [, [price, volume]] of Object.entries(sources)) {
      if (volume > 0) {
        weightedSum += price * volume;
        totalVolume += volume;
      }
    }

    return totalVolume > 0 ? weightedSum / totalVolume : 0;
  }
}
