const CACHE_NAME = 'elara-vwap-cache-v2';
const ITC_VWAP_API = 'https://ix-api.interchained.org/api/market/vwap';
const ITC_DEXTRADE_TICKER = 'https://api.dex-trade.com/v1/public/ticker?pair=ITCUSDT';
const BTC_TICKER_API = 'https://ix-api.interchained.org/api/news/ticker/btc';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  if (url.pathname.includes('/api/vwap/itc')) {
    event.respondWith(fetchITCPrice());
  }
  
  if (url.pathname.includes('/api/vwap/btc')) {
    event.respondWith(fetchBTCPrice());
  }
});

async function fetchITCPrice() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match('vwap-itc');
    
    if (cachedResponse) {
      const data = await cachedResponse.json();
      const age = Date.now() - data.timestamp;
      
      if (age < 60000) {
        return new Response(JSON.stringify(data), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
    
    const [vwapResponse, tickerResponse] = await Promise.all([
      fetch(ITC_VWAP_API, { mode: 'cors', headers: { 'Accept': 'application/json' } }),
      fetch(ITC_DEXTRADE_TICKER, { mode: 'cors', headers: { 'Accept': 'application/json' } })
    ]);

    let calculatedVWAP = 0;
    let totalVolume = 0;
    const sources = {};

    if (vwapResponse.ok) {
      const apiData = await vwapResponse.json();
      const exchanges = Array.isArray(apiData) ? apiData : Object.values(apiData);
      
      for (const exchange of exchanges) {
        const pair = exchange.pair || exchange.symbol || '';
        const volume = parseFloat(exchange.volume_24h || exchange.volume || 0);
        const vwap = parseFloat(exchange.vwap || exchange.price || exchange.last_price || 0);
        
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

    if (tickerResponse.ok) {
      const tickerData = await tickerResponse.json();
      if (tickerData?.status && tickerData?.data) {
        change24h = parseFloat(tickerData.data.percent_сhange || '0');
        high24h = parseFloat(tickerData.data.high || '0');
        low24h = parseFloat(tickerData.data.low || '0');
        if (calculatedVWAP <= 0) {
          calculatedVWAP = parseFloat(tickerData.data.last || '0');
        }
      }
    }
    
    const data = {
      price: calculatedVWAP,
      change24h: change24h,
      high24h: high24h,
      low24h: low24h,
      volume24h: totalVolume,
      sources: sources,
      timestamp: Date.now()
    };
    
    await cache.put('vwap-itc', new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' }
    }));
    
    return new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' }
    });
    
  } catch (error) {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match('vwap-itc');
    if (cachedResponse) {
      return cachedResponse.clone();
    }
    
    return new Response(JSON.stringify({
      price: 0.01,
      change24h: 0,
      sources: {},
      timestamp: Date.now()
    }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

async function fetchBTCPrice() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match('vwap-btc');
    
    if (cachedResponse) {
      const data = await cachedResponse.json();
      const age = Date.now() - data.timestamp;
      
      if (age < 60000) {
        return new Response(JSON.stringify(data), {
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
    
    const response = await fetch(BTC_TICKER_API, {
      mode: 'cors',
      headers: { 'Accept': 'application/json' }
    });
    
    if (!response.ok) throw new Error('BTC ticker API failed');
    
    const json = await response.json();
    
    if (!json.success || !json.data) throw new Error('Invalid response');
    
    const d = json.data;
    
    const data = {
      price: parseFloat(d.vwap) || parseFloat(d.median_price) || 0,
      high24h: parseFloat(d.high_24h) || 0,
      low24h: parseFloat(d.low_24h) || 0,
      volume24h: parseFloat(d.volume_24h) || 0,
      change24h: parseFloat(d.change_24h) || 0,
      source: 'Interchained',
      timestamp: Date.now()
    };
    
    await cache.put('vwap-btc', new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' }
    }));
    
    return new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' }
    });
    
  } catch (error) {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match('vwap-btc');
    if (cachedResponse) {
      return cachedResponse.clone();
    }
    
    return new Response(JSON.stringify({
      price: 96000,
      high24h: 97000,
      low24h: 94000,
      volume24h: 0,
      change24h: 0,
      source: 'fallback',
      timestamp: Date.now()
    }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
