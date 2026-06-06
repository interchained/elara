<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { marked } from 'marked';
  import {
    sendMessage, loadHistory, clearHistory, provisionWorkspace,
    inferIntent, isMarketQuery,
    type ChatMessage, type MalachiIntent,
  } from '../services/malachiService';
  import { WalletStorageService } from '../utils/walletStorage';
  import { priceCacheService } from '../services/priceCacheService';
  import { haptics } from '../utils/haptics';
  import { Browser } from '@capacitor/browser';

  marked.use({ gfm: true, breaks: true });
  function renderMd(text: string): string {
    try { return marked.parse(text) as string; }
    catch { return `<p>${text}</p>`; }
  }

  export let onBack: () => void = () => {};

  // ── Wallet context ──────────────────────────────────────────────────────────
  let wallet: any = null;
  let walletCtx: any = null;

  // ── Chat state ──────────────────────────────────────────────────────────────
  let messages: ChatMessage[] = [];
  let inputText = '';
  let isTyping = false;
  let toolStatus: string | null = null;   // inline tool call label
  let chatEl: HTMLDivElement;

  // ── Inferred intent (drives input hints & UI accents) ──────────────────────
  let currentIntent: MalachiIntent = 'general';
  $: currentIntent = inputText.length > 2 ? inferIntent(inputText) : 'general';

  const intentMeta: Record<MalachiIntent, { hint: string; accent: string; icon: string }> = {
    market:    { hint: 'Live prices from Kraken + Elara', accent: '#00FF88', icon: '📈' },
    wallet:    { hint: 'Your wallet, keys, transactions',  accent: '#00F0FF', icon: '🔐' },
    security:  { hint: 'Security & self-custody guidance', accent: '#B478FF', icon: '🛡️' },
    ecosystem: { hint: 'Interchained ecosystem knowledge', accent: '#FFD700', icon: '🌐' },
    general:   { hint: '',                                 accent: '#FFD700', icon: ''   },
  };
  $: meta = intentMeta[currentIntent];

  // ── Market strip ───────────────────────────────────────────────────────────
  interface MarketCard { label: string; price: string; change: string; positive: boolean; }
  let marketCards: MarketCard[] = [];
  let marketLoading = true;
  let marketTimer: number;

  // ── iNEWS feed ─────────────────────────────────────────────────────────────
  interface NewsPost { id: string; title: string; author?: string; created_at?: string; slug?: string; }
  let newsPosts: NewsPost[] = [];
  let newsLoading = true;

  // ── Online status ──────────────────────────────────────────────────────────
  let malachiOnline = true;

  // ─────────────────────────────────────────────────────────────────────────────
  onMount(async () => {
    wallet = WalletStorageService.getActiveWallet();
    if (wallet) walletCtx = { btcBalance: 0, itcBalance: 0, btcAddress: wallet.btc?.address || '', itcAddress: wallet.itc?.address || '' };
    messages = loadHistory().filter(m => m.role === 'user' || m.role === 'assistant');
    if (!messages.length) {
      messages = [{ role: 'assistant', content: "I am Malachi. The all-seeing eye of Interchained — every block confirmed, every mempool watched, every address known. Not a chatbot. The network itself, speaking. What do you seek?" }];
    }
    await tick(); scrollToBottom();
    provisionWorkspace(walletCtx ? JSON.stringify(walletCtx) : undefined);
    fetchMarket();
    fetchNews();
    marketTimer = setInterval(fetchMarket, 60000) as unknown as number;
  });

  onDestroy(() => clearInterval(marketTimer));

  // ── Market fetch ────────────────────────────────────────────────────────────
  async function fetchMarket() {
    try {
      const [btcRes, ethRes, bnbRes] = await Promise.allSettled([
        fetch('https://api.kraken.com/0/public/Ticker?pair=XXBTZUSD').then(r => r.json()),
        fetch('https://api.kraken.com/0/public/Ticker?pair=XETHZUSD').then(r => r.json()),
        fetch('https://api.kraken.com/0/public/Ticker?pair=BNBUSD').then(r => r.json()),
      ]);
      const itcData = priceCacheService.getPriceData('ITC');
      const cards: MarketCard[] = [];
      const parseKraken = (res: PromiseSettledResult<any>, key: string, decimals: number): MarketCard | null => {
        if (res.status !== 'fulfilled') return null;
        const k = res.value?.result?.[key];
        if (!k) return null;
        const p = parseFloat(k.c?.[0] ?? 0);
        const chg = k.P ? parseFloat(k.P) : 0;
        return { label: `${key === 'XXBTZUSD' ? 'BTC' : key === 'XETHZUSD' ? 'ETH' : 'BNB'} · Kraken`, price: `$${p.toLocaleString('en-US', { maximumFractionDigits: decimals })}`, change: chg ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : '', positive: chg >= 0 };
      };
      const btc = parseKraken(btcRes, 'XXBTZUSD', 0); if (btc) cards.push(btc);
      const eth = parseKraken(ethRes, 'XETHZUSD', 0); if (eth) cards.push(eth);
      const bnb = parseKraken(bnbRes, 'BNBUSD',   2); if (bnb) cards.push(bnb);
      const itcPrice = priceCacheService.getPrice('ITC') ?? 0;
      cards.push({ label: 'ITC · Elara', price: `$${itcPrice.toFixed(4)}`, change: `${(itcData?.change24h ?? 0) >= 0 ? '+' : ''}${(itcData?.change24h ?? 0).toFixed(2)}%`, positive: (itcData?.change24h ?? 0) >= 0 });
      marketCards = cards;
    } catch {}
    marketLoading = false;
  }

  // ── News fetch ──────────────────────────────────────────────────────────────
  async function fetchNews() {
    try {
      const res = await fetch('https://ix-api.interchained.org/api/inews/blog/posts?category=crypto&limit=3');
      if (res.ok) newsPosts = ((await res.json()).posts ?? []).slice(0, 3);
    } catch {}
    newsLoading = false;
  }

  // ── Send ────────────────────────────────────────────────────────────────────
  async function handleSend() {
    const text = inputText.trim();
    if (!text || isTyping) return;
    haptics.light();
    inputText = '';
    messages = [...messages, { role: 'user', content: text }];
    await tick(); scrollToBottom();

    isTyping = true;
    toolStatus = null;

    const result = await sendMessage(text, walletCtx, (status) => {
      toolStatus = status;
    });

    isTyping = false;
    toolStatus = null;

    if (result.content && result.content.trim()) {
      messages = [...messages, { role: 'assistant', content: result.content }];
      await tick(); scrollToBottom();
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  function scrollToBottom() {
    if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;
  }

  function formatNewsDate(dt?: string) {
    if (!dt) return '';
    try { return new Date(dt).toLocaleDateString([], { month: 'short', day: 'numeric' }); }
    catch { return dt; }
  }

  async function openNewsPost(post: NewsPost) {
    try {
      const slug = post.slug || post.id;
      await Browser.open({ url: `https://ix-api.interchained.org/api/inews/blog/post/${slug}` });
    } catch {}
  }

  // Dynamic input placeholder based on intent
  const placeholders: Record<MalachiIntent, string> = {
    market:    'Ask about prices…',
    wallet:    'Ask about your wallet…',
    security:  'Ask about security…',
    ecosystem: 'Ask about the ecosystem…',
    general:   'Ask Malachi anything…',
  };
  $: placeholder = placeholders[currentIntent];
</script>

<div class="malachi-screen">

  <!-- ── Header ── -->
  <div class="header">
    <button class="back-btn" on:click={onBack} data-testid="button-back-malachi">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>
    </button>
    <div class="header-identity">
      <div class="header-avatar">
        <img src="/assets/malachi-avatar.png" alt="Malachi" class="avatar-img" />
        <div class="avatar-ring"></div>
      </div>
      <div>
        <div class="header-name">Malachi</div>
        <div class="header-status">
          <span class="status-dot online"></span>
          Smart Wallet Concierge
        </div>
      </div>
    </div>
    <button class="clear-btn" on:click={() => { clearHistory(); messages = [{ role: 'assistant', content: 'Memory cleared. I am reset.' }]; }} title="Clear history">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
    </button>
  </div>

  <!-- ── Market Strip ── -->
  <div class="market-strip">
    {#if marketLoading}
      {#each [1,2,3,4] as _}
        <div class="market-card shimmer-card"></div>
      {/each}
    {:else}
      {#each marketCards as card}
        <div class="market-card">
          <div class="mc-label">{card.label}</div>
          <div class="mc-price">{card.price}</div>
          {#if card.change}<div class="mc-change" class:pos={card.positive} class:neg={!card.positive}>{card.change}</div>{/if}
        </div>
      {/each}
    {/if}
  </div>

  <!-- ── Chat Area ── -->
  <div class="chat-area" bind:this={chatEl}>
    {#each messages as msg, i (i)}
      {#if msg.role === 'user' || msg.role === 'assistant'}
        <div class="msg {msg.role}" in:fly={{ y: 10, duration: 200 }}>
          {#if msg.role === 'assistant'}
            <div class="msg-avatar-sm"><img src="/assets/malachi-avatar.png" alt="M" /></div>
          {/if}
          <div class="msg-bubble" class:md-bubble={msg.role === 'assistant'}>
            {#if msg.role === 'assistant'}
              {@html renderMd(msg.content ?? '')}
            {:else}
              <p>{msg.content}</p>
            {/if}
          </div>
        </div>
      {/if}
    {/each}

    <!-- Thinking / tool-call indicator -->
    {#if isTyping}
      <div class="msg assistant" in:fade={{ duration: 180 }} out:fade={{ duration: 150 }}>
        <div class="msg-avatar-sm"><img src="/assets/malachi-avatar.png" alt="M" /></div>
        {#if toolStatus}
          <div class="msg-bubble tool-status-bubble" in:fade={{ duration: 200 }}>
            <span class="tool-pulse"></span>
            <span class="tool-label">{toolStatus}</span>
          </div>
        {:else}
          <div class="msg-bubble typing">
            <span></span><span></span><span></span>
          </div>
        {/if}
      </div>
    {/if}
  </div>

  <!-- ── iNEWS Feed ── -->
  {#if !newsLoading && newsPosts.length}
    <div class="news-section">
      <div class="news-label">iNEWS · Crypto Feed</div>
      {#each newsPosts as post}
        <button class="news-card" on:click={() => openNewsPost(post)} data-testid="news-card-{post.id}">
          <div class="nc-title">{post.title}</div>
          <div class="nc-meta">
            {#if post.author}<span>{post.author}</span>{/if}
            {#if post.created_at}<span class="nc-date">{formatNewsDate(post.created_at)}</span>{/if}
          </div>
        </button>
      {/each}
    </div>
  {/if}

  <!-- ── Input Bar ── -->
  <div class="input-bar" style="--intent-accent: {meta.accent}">
    <!-- Intent hint strip -->
    {#if currentIntent !== 'general' && inputText.length > 2}
      <div class="intent-hint" in:fade={{ duration: 150 }} out:fade={{ duration: 100 }}>
        <span class="intent-icon">{meta.icon}</span>
        <span class="intent-text">{meta.hint}</span>
      </div>
    {/if}
    <div class="input-row">
      <textarea
        class="input-field"
        {placeholder}
        bind:value={inputText}
        on:keydown={handleKeydown}
        rows="1"
        data-testid="input-malachi"
      ></textarea>
      <button
        class="send-btn"
        class:market-mode={currentIntent === 'market'}
        on:click={handleSend}
        disabled={!inputText.trim() || isTyping}
        data-testid="button-malachi-send"
      >
        {#if currentIntent === 'market' && inputText.length > 2}
          <span style="font-size:16px">📈</span>
        {:else}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="22" y1="2" x2="11" y2="13"/>
            <polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
        {/if}
      </button>
    </div>
  </div>

</div>

<style>
  .malachi-screen {
    position: fixed; inset: 0; z-index: 1001;
    display: flex; flex-direction: column;
    background: #060810; color: #e8f0fe; overflow: hidden;
  }

  /* ── Header ── */
  .header {
    display: flex; align-items: center; gap: 12px;
    padding: 12px 16px;
    padding-top: max(16px, env(safe-area-inset-top));
    border-bottom: 1px solid rgba(0,240,255,0.08);
    background: rgba(6,8,18,0.95);
    flex-shrink: 0; z-index: 10;
  }
  .back-btn, .clear-btn {
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
    color: rgba(255,255,255,0.5); width: 36px; height: 36px;
    border-radius: 10px; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0; transition: all 0.2s;
  }
  .back-btn:active, .clear-btn:active { transform: scale(0.9); }
  .header-identity { flex: 1; display: flex; align-items: center; gap: 10px; }
  .header-avatar { position: relative; width: 42px; height: 42px; flex-shrink: 0; }
  .avatar-img { width: 42px; height: 42px; border-radius: 50%; object-fit: cover; border: 1.5px solid rgba(255,215,0,0.4); }
  .avatar-ring { position: absolute; inset: -3px; border-radius: 50%; border: 1px solid rgba(0,240,255,0.35); animation: ring-spin 8s linear infinite; }
  @keyframes ring-spin { to { transform: rotate(360deg); } }
  .header-name { font-size: 16px; font-weight: 800; color: #FFD700; letter-spacing: 0.5px; }
  .header-status { font-size: 10px; color: rgba(255,255,255,0.4); display: flex; align-items: center; gap: 5px; margin-top: 2px; }
  .status-dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,0.2); }
  .status-dot.online { background: #00FF88; box-shadow: 0 0 6px #00FF88; animation: dot-pulse 1.8s ease-in-out infinite; }
  @keyframes dot-pulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }

  /* ── Market Strip ── */
  .market-strip { display: flex; gap: 7px; padding: 8px 14px; overflow-x: auto; flex-shrink: 0; scrollbar-width: none; }
  .market-strip::-webkit-scrollbar { display: none; }
  .market-card { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,215,0,0.12); border-radius: 10px; padding: 7px 10px; min-width: 88px; flex-shrink: 0; }
  .shimmer-card { height: 50px; background: linear-gradient(90deg, rgba(255,255,255,0.03) 25%, rgba(255,255,255,0.06) 50%, rgba(255,255,255,0.03) 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; }
  @keyframes shimmer { 0% { background-position:200% 0; } 100% { background-position:-200% 0; } }
  .mc-label { font-size: 8px; color: rgba(255,255,255,0.35); letter-spacing: 0.4px; text-transform: uppercase; margin-bottom: 3px; }
  .mc-price { font-size: 12px; font-weight: 700; color: #FFD700; }
  .mc-change { font-size: 9px; font-weight: 600; margin-top: 2px; }
  .mc-change.pos { color: #00FF88; }
  .mc-change.neg { color: #FF4444; }

  /* ── Chat Area ── */
  .chat-area { flex: 1; overflow-y: auto; padding: 12px 14px 8px; display: flex; flex-direction: column; gap: 12px; scrollbar-width: none; }
  .chat-area::-webkit-scrollbar { display: none; }

  .msg { display: flex; gap: 8px; align-items: flex-end; }
  .msg.user { flex-direction: row-reverse; }
  .msg-avatar-sm { width: 28px; height: 28px; border-radius: 50%; overflow: hidden; flex-shrink: 0; border: 1px solid rgba(255,215,0,0.3); }
  .msg-avatar-sm img { width: 100%; height: 100%; object-fit: cover; }

  .msg-bubble { max-width: 78%; padding: 10px 14px; border-radius: 18px; font-size: 13px; line-height: 1.5; }
  .msg-bubble p { margin: 0 0 8px; }
  .msg-bubble p:last-child { margin-bottom: 0; }
  .msg.assistant .msg-bubble { background: rgba(255,255,255,0.05); border: 1px solid rgba(0,240,255,0.15); color: rgba(255,255,255,0.88); border-bottom-left-radius: 4px; }
  .msg.user .msg-bubble { background: linear-gradient(135deg, rgba(255,215,0,0.15), rgba(255,140,0,0.1)); border: 1px solid rgba(255,215,0,0.3); color: #fff; border-bottom-right-radius: 4px; }

  /* Typing dots */
  .msg-bubble.typing { display: flex; gap: 5px; align-items: center; padding: 12px 16px; }
  .msg-bubble.typing span { width: 6px; height: 6px; border-radius: 50%; background: rgba(0,240,255,0.7); animation: dot-bounce 1.2s ease-in-out infinite; }
  .msg-bubble.typing span:nth-child(2) { animation-delay: 0.2s; }
  .msg-bubble.typing span:nth-child(3) { animation-delay: 0.4s; }
  @keyframes dot-bounce { 0%,80%,100% { transform:scale(0.7); opacity:0.4; } 40% { transform:scale(1); opacity:1; } }

  /* Tool status bubble */
  .tool-status-bubble {
    display: flex; align-items: center; gap: 8px;
    padding: 9px 14px;
    background: rgba(0,240,255,0.05);
    border: 1px solid rgba(0,240,255,0.2);
    border-bottom-left-radius: 4px;
  }
  .tool-pulse {
    width: 7px; height: 7px; border-radius: 50%;
    background: #00F0FF;
    box-shadow: 0 0 8px #00F0FF;
    animation: tool-throb 0.9s ease-in-out infinite;
    flex-shrink: 0;
  }
  @keyframes tool-throb { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:0.4; transform:scale(0.7); } }
  .tool-label { font-size: 11px; color: #00F0FF; letter-spacing: 0.3px; }

  /* ── HOLOGRAPHIC MARKDOWN ── */
  @keyframes holo-shift { 0% { background-position:0% 50%; } 50% { background-position:100% 50%; } 100% { background-position:0% 50%; } }
  :global(.md-bubble *) { box-sizing: border-box; }
  :global(.md-bubble p) { margin: 0 0 8px; color: rgba(230,240,255,0.90); line-height: 1.65; }
  :global(.md-bubble p:last-child) { margin-bottom: 0; }
  :global(.md-bubble h1),:global(.md-bubble h2),:global(.md-bubble h3),:global(.md-bubble h4) { margin: 14px 0 6px; font-weight: 800; background: linear-gradient(135deg,#00F0FF 0%,#FFD700 35%,#B478FF 65%,#00F0FF 100%); background-size:300% 300%; -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text; animation:holo-shift 4s ease infinite; }
  :global(.md-bubble h1) { font-size:17px; } :global(.md-bubble h2) { font-size:15px; } :global(.md-bubble h3) { font-size:13px; } :global(.md-bubble h4) { font-size:12px; }
  :global(.md-bubble h1:first-child),:global(.md-bubble h2:first-child),:global(.md-bubble h3:first-child) { margin-top:0; }
  :global(.md-bubble strong) { font-weight:800; background:linear-gradient(90deg,#FFD700,#FFF4A0,#FFB300); background-size:200% 100%; -webkit-background-clip:text; -webkit-text-fill-color:transparent; background-clip:text; animation:holo-shift 3s ease infinite; }
  :global(.md-bubble em) { color:#B478FF; font-style:italic; }
  :global(.md-bubble code) { font-family:'SF Mono','Fira Code',monospace; font-size:11.5px; padding:2px 6px; border-radius:5px; background:rgba(0,240,255,0.07); border:1px solid rgba(0,240,255,0.25); color:#00F0FF; }
  :global(.md-bubble pre) { background:rgba(0,0,0,0.45); border:1px solid rgba(0,240,255,0.20); border-left:3px solid #00F0FF; border-radius:10px; padding:12px 14px; overflow-x:auto; margin:10px 0; }
  :global(.md-bubble pre code) { background:none; border:none; padding:0; color:rgba(200,240,255,0.85); font-size:11px; line-height:1.6; }
  :global(.md-bubble blockquote) { margin:10px 0; padding:8px 12px; border-left:3px solid rgba(255,215,0,0.6); background:rgba(255,215,0,0.04); border-radius:0 8px 8px 0; color:rgba(255,248,200,0.80); font-style:italic; }
  :global(.md-bubble ul),:global(.md-bubble ol) { margin:6px 0 8px 0; padding-left:18px; color:rgba(230,240,255,0.88); }
  :global(.md-bubble li) { margin-bottom:4px; line-height:1.55; }
  :global(.md-bubble ul li::marker) { color:#00F0FF; }
  :global(.md-bubble ol li::marker) { color:#FFD700; font-weight:700; }
  :global(.md-bubble a) { color:#00F0FF; text-decoration:underline; text-underline-offset:2px; text-decoration-color:rgba(0,240,255,0.4); }
  :global(.md-bubble a:active) { color:#FFD700; }
  :global(.md-bubble hr) { border:none; height:1px; background:linear-gradient(90deg,transparent,rgba(0,240,255,0.5),rgba(255,215,0,0.5),rgba(180,120,255,0.5),transparent); margin:12px 0; }
  :global(.md-bubble table) { width:100%; border-collapse:collapse; font-size:11.5px; margin:10px 0; }
  :global(.md-bubble th) { background:rgba(0,240,255,0.08); border:1px solid rgba(0,240,255,0.20); padding:6px 10px; font-weight:700; color:#00F0FF; text-align:left; }
  :global(.md-bubble td) { border:1px solid rgba(255,255,255,0.08); padding:5px 10px; color:rgba(230,240,255,0.80); }
  :global(.md-bubble tr:nth-child(even) td) { background:rgba(255,255,255,0.02); }

  /* ── iNEWS Feed ── */
  .news-section { padding: 8px 14px 12px; flex-shrink: 0; border-top: 1px solid rgba(255,255,255,0.05); }
  .news-label { font-size: 9px; letter-spacing: 1.5px; text-transform: uppercase; color: rgba(255,215,0,0.5); margin-bottom: 8px; }
  .news-card { display: block; width: 100%; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.06); border-radius: 12px; padding: 10px 12px; margin-bottom: 6px; text-align: left; cursor: pointer; transition: border-color 0.2s; }
  .news-card:active { border-color: rgba(255,215,0,0.3); }
  .nc-title { font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.8); line-height: 1.4; margin-bottom: 4px; }
  .nc-meta { display: flex; gap: 8px; font-size: 10px; color: rgba(255,255,255,0.3); }
  .nc-date { margin-left: auto; }

  /* ── Input Bar ── */
  .input-bar {
    display: flex; flex-direction: column; gap: 0;
    padding: 8px 14px;
    padding-bottom: max(12px, env(safe-area-inset-bottom));
    background: rgba(6,8,18,0.97);
    border-top: 1px solid rgba(255,215,0,0.08);
    flex-shrink: 0;
  }
  .intent-hint {
    display: flex; align-items: center; gap: 6px;
    padding: 4px 2px 6px;
    font-size: 10px; color: var(--intent-accent, #FFD700);
    opacity: 0.75; letter-spacing: 0.2px;
  }
  .intent-icon { font-size: 11px; }
  .intent-text {}

  .input-row { display: flex; gap: 10px; align-items: flex-end; }
  .input-field {
    flex: 1; background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,255,255,0.1); border-radius: 16px;
    padding: 11px 14px; color: #fff; font-size: 13px;
    resize: none; font-family: inherit; outline: none;
    line-height: 1.4; max-height: 90px;
    transition: border-color 0.2s;
  }
  .input-field:focus { border-color: rgba(255,215,0,0.3); }
  .input-field::placeholder { color: rgba(255,255,255,0.25); }
  .send-btn {
    width: 42px; height: 42px;
    background: linear-gradient(135deg, rgba(255,215,0,0.25), rgba(0,240,255,0.15));
    border: 1px solid rgba(255,215,0,0.4); border-radius: 14px;
    color: #FFD700; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0; transition: all 0.2s;
    box-shadow: 0 0 12px rgba(255,215,0,0.1);
  }
  .send-btn.market-mode {
    background: linear-gradient(135deg, rgba(0,255,136,0.2), rgba(0,240,255,0.15));
    border-color: rgba(0,255,136,0.5);
    box-shadow: 0 0 14px rgba(0,255,136,0.15);
  }
  .send-btn:disabled { opacity: 0.3; cursor: not-allowed; }
  .send-btn:not(:disabled):active { transform: scale(0.9); }
</style>
