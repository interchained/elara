// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Exchange Rate Service
 * Free API: exchangerate-api.com (1,500 requests/month, no API key)
 * Caches rates for 24 hours in localStorage
 */

export interface ExchangeRates {
  base: string;
  rates: Record<string, number>;
  timestamp: number;
}

export class ExchangeRateService {
  private static readonly API_URL = 'https://api.exchangerate-api.com/v4/latest/USD';
  private static readonly CACHE_KEY = 'elara_exchange_rates';
  private static readonly CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

  /**
   * Get exchange rates (from cache or API)
   */
  static async getRates(): Promise<ExchangeRates> {
    try {
      // Check cache first
      const cached = this.getCachedRates();
      if (cached) {
        console.log('✅ Using cached exchange rates');
        return cached;
      }

      // Fetch from API
      console.log('🌐 Fetching fresh exchange rates...');
      const response = await fetch(this.API_URL);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      
      const rates: ExchangeRates = {
        base: data.base || 'USD',
        rates: data.rates || {},
        timestamp: Date.now()
      };

      // Cache the rates
      this.cacheRates(rates);
      console.log('✅ Exchange rates cached for 24 hours');
      
      return rates;
    } catch (error) {
      console.error('❌ Failed to fetch exchange rates:', error);
      
      // Try to return stale cache as fallback
      const stale = this.getCachedRates(true);
      if (stale) {
        console.log('⚠️ Using stale cached rates as fallback');
        return stale;
      }

      // Return default rates (all 1:1) if everything fails
      return this.getDefaultRates();
    }
  }

  /**
   * Convert USD amount to target currency
   */
  static async convert(usdAmount: number, targetCurrency: string): Promise<number> {
    const rates = await this.getRates();
    const rate = rates.rates[targetCurrency] || 1;
    return usdAmount * rate;
  }

  /**
   * Format currency with proper symbol and decimals
   */
  static formatCurrency(amount: number, currency: string, customDecimals?: number): string {
    const symbols: Record<string, string> = {
      USD: '$',
      EUR: '€',
      GBP: '£',
      JPY: '¥',
      AUD: 'A$',
      CAD: 'C$',
      CHF: 'CHF',
      CNY: '¥',
      INR: '₹',
      KRW: '₩',
      RUB: '₽',
      BRL: 'R$',
      MXN: 'MX$',
      ZAR: 'R'
    };

    const symbol = symbols[currency] || currency + ' ';
    
    // Use custom decimals if provided, otherwise default based on currency
    const decimals = customDecimals !== undefined 
      ? customDecimals 
      : (currency === 'JPY' || currency === 'KRW' ? 0 : 2);
    
    return `${symbol}${amount.toFixed(decimals)}`;
  }

  /**
   * Get supported currencies
   */
  static getSupportedCurrencies(): Array<{ code: string; name: string }> {
    return [
      { code: 'USD', name: 'US Dollar' },
      { code: 'EUR', name: 'Euro' },
      { code: 'GBP', name: 'British Pound' },
      { code: 'JPY', name: 'Japanese Yen' },
      { code: 'AUD', name: 'Australian Dollar' },
      { code: 'CAD', name: 'Canadian Dollar' },
      { code: 'CHF', name: 'Swiss Franc' },
      { code: 'CNY', name: 'Chinese Yuan' },
      { code: 'INR', name: 'Indian Rupee' },
      { code: 'KRW', name: 'South Korean Won' },
      { code: 'RUB', name: 'Russian Ruble' },
      { code: 'BRL', name: 'Brazilian Real' },
      { code: 'MXN', name: 'Mexican Peso' },
      { code: 'ZAR', name: 'South African Rand' }
    ];
  }

  /**
   * Get cached rates if still valid
   */
  private static getCachedRates(allowStale = false): ExchangeRates | null {
    try {
      const cached = localStorage.getItem(this.CACHE_KEY);
      if (!cached) return null;

      const rates: ExchangeRates = JSON.parse(cached);
      const age = Date.now() - rates.timestamp;

      if (allowStale || age < this.CACHE_DURATION) {
        return rates;
      }

      return null;
    } catch (error) {
      console.error('Failed to read cached rates:', error);
      return null;
    }
  }

  /**
   * Cache exchange rates
   */
  private static cacheRates(rates: ExchangeRates): void {
    try {
      localStorage.setItem(this.CACHE_KEY, JSON.stringify(rates));
    } catch (error) {
      console.error('Failed to cache rates:', error);
    }
  }

  /**
   * Get default rates (fallback when API fails)
   */
  private static getDefaultRates(): ExchangeRates {
    return {
      base: 'USD',
      rates: {
        USD: 1,
        EUR: 0.92,
        GBP: 0.79,
        JPY: 149.5,
        AUD: 1.52,
        CAD: 1.36,
        CHF: 0.88,
        CNY: 7.24,
        INR: 83.12,
        KRW: 1319,
        RUB: 92.5,
        BRL: 4.97,
        MXN: 17.1,
        ZAR: 18.5
      },
      timestamp: Date.now()
    };
  }

  /**
   * Clear cached rates (force refresh)
   */
  static clearCache(): void {
    localStorage.removeItem(this.CACHE_KEY);
    console.log('🗑️ Exchange rate cache cleared');
  }
}
