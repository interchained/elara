// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
export interface MarketCapData {
  marketCap: number;
  supply: number;
  price: number;
}

class MarketCapService {
  private readonly EXPLORER_API = 'https://explorer.interchained.org/api/blockchain/coins';
  private readonly STATS_FALLBACK_API = 'https://gamex.electronero.org/stats/itc_stats.php';
  private cachedSupply: number | null = null;
  private lastFetchTime = 0;
  private readonly CACHE_DURATION = 300000;

  async getITCSupply(): Promise<number> {
    if (this.cachedSupply && Date.now() - this.lastFetchTime < this.CACHE_DURATION) {
      return this.cachedSupply;
    }

    const supply = await this.fetchFromExplorer() || await this.fetchFromStats();

    if (supply && supply > 0) {
      this.cachedSupply = supply;
      this.lastFetchTime = Date.now();
      console.log('📊 ITC Circulating Supply:', supply.toFixed(2), 'ITC');
      return supply;
    }

    console.log('ℹ️ Using fallback ITC supply: 548,237.30 ITC');
    return this.cachedSupply || 548237.30;
  }

  private async fetchFromExplorer(): Promise<number | null> {
    try {
      const response = await fetch(this.EXPLORER_API, {
        method: 'GET',
        mode: 'cors',
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) return null;

      const data = await response.json();
      const supply = parseFloat(data.supply);
      return (supply && !isNaN(supply)) ? supply : null;
    } catch {
      return null;
    }
  }

  private async fetchFromStats(): Promise<number | null> {
    try {
      const response = await fetch(this.STATS_FALLBACK_API, {
        method: 'GET',
        mode: 'cors',
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) return null;

      const data = await response.json();
      const supply = parseFloat(data.circulating);
      return (supply && !isNaN(supply)) ? supply : null;
    } catch {
      return null;
    }
  }

  async getITCMarketCap(price: number): Promise<MarketCapData> {
    const supply = await this.getITCSupply();
    const marketCap = supply * price;

    return {
      marketCap,
      supply,
      price
    };
  }

  formatMarketCap(marketCap: number): string {
    if (marketCap >= 1000000000) {
      return `$${(marketCap / 1000000000).toFixed(2)}B`;
    } else if (marketCap >= 1000000) {
      return `$${(marketCap / 1000000).toFixed(2)}M`;
    } else if (marketCap >= 1000) {
      return `$${(marketCap / 1000).toFixed(2)}K`;
    }
    return `$${marketCap.toFixed(2)}`;
  }
}

export const marketCapService = new MarketCapService();
