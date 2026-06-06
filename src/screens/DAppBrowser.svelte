<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { ArrowLeft, Compass, Bookmark, BookmarkCheck, X, Star, Search, ExternalLink } from 'lucide-svelte';
  import { haptics } from '../utils/haptics';
  import { toastStore } from '../stores/toastStore';

  export let onNavigate: (screen: string, data?: any) => void;

  interface DAppBookmark {
    title: string;
    url: string;
    emoji: string;
  }

  const STORAGE_KEY = 'elara_dapp_bookmarks';

  const DEFAULT_BOOKMARKS: DAppBookmark[] = [
    { title: 'Interchained Explorer', url: 'https://explorer.interchained.org', emoji: '🔍' },
    { title: 'DexTrade ITC/USDT', url: 'https://dex-trade.com/spot/trading/ITCUSDT', emoji: '📈' },
    { title: 'Interchained.org', url: 'https://interchained.org', emoji: '⛓' },
    { title: 'Mempool.space', url: 'https://mempool.space', emoji: '₿' },
    { title: 'Uniswap', url: 'https://app.uniswap.org', emoji: '🦄' },
    { title: 'CoinGecko', url: 'https://coingecko.com', emoji: '🦎' },
  ];

  let urlInput = '';
  let bookmarks: DAppBookmark[] = [];
  let showAddModal = false;
  let newTitle = '';
  let newUrl = '';
  let newEmoji = '🌐';

  onMount(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { bookmarks = JSON.parse(saved); }
      catch (_) { bookmarks = [...DEFAULT_BOOKMARKS]; }
    } else {
      bookmarks = [...DEFAULT_BOOKMARKS];
    }
  });

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
  }

  async function openUrl(url: string) {
    let target = url.trim();
    if (!target) return;
    if (!/^https?:\/\//i.test(target)) {
      target = target.includes('.') && !target.includes(' ')
        ? 'https://' + target
        : 'https://www.google.com/search?q=' + encodeURIComponent(target);
    }
    haptics.light();
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: target, presentationStyle: 'popover' });
    } catch (_) {
      // Fallback for web/dev
      window.open(target, '_blank');
    }
  }

  function handleSearch(e: KeyboardEvent | MouseEvent) {
    if (e instanceof KeyboardEvent && e.key !== 'Enter') return;
    if (!urlInput.trim()) return;
    openUrl(urlInput);
    urlInput = '';
  }

  function removeBookmark(url: string) {
    bookmarks = bookmarks.filter(b => b.url !== url);
    save();
    toastStore.show('Bookmark removed', 'info');
  }

  function confirmAdd() {
    if (!newUrl.trim()) return;
    let url = newUrl.trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    const title = newTitle.trim() || url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
    bookmarks = [...bookmarks, { title, url, emoji: newEmoji || '🌐' }];
    save();
    newTitle = ''; newUrl = ''; newEmoji = '🌐';
    showAddModal = false;
    toastStore.success('Bookmark added');
    haptics.light();
  }
</script>

<div class="dapp-browser" data-testid="screen-dapp" in:fade={{ duration: 200 }}>

  <!-- Header -->
  <div class="header">
    <button class="icon-btn" on:click={() => { haptics.light(); onNavigate('dashboard'); }} data-testid="button-back">
      <ArrowLeft size={20} />
    </button>
    <div class="header-title">
      <Compass size={15} />
      <span>DApp Browser</span>
    </div>
    <button class="icon-btn gold" on:click={() => showAddModal = true} data-testid="button-add-bookmark">
      <Bookmark size={20} />
    </button>
  </div>

  <!-- Search / URL Bar -->
  <div class="search-bar">
    <Search size={14} class="search-icon" />
    <input
      class="search-input"
      type="url"
      inputmode="url"
      placeholder="Search or enter URL..."
      bind:value={urlInput}
      on:keydown={handleSearch}
      data-testid="input-url"
    />
    {#if urlInput}
      <button class="clear-btn" on:click={() => urlInput = ''} data-testid="button-url-clear"><X size={13} /></button>
    {/if}
    <button class="go-btn" on:click={handleSearch} data-testid="button-url-go">
      <ExternalLink size={14} />
    </button>
  </div>

  <!-- Notice -->
  <div class="open-notice">
    Pages open in your device's secure browser
  </div>

  <!-- Bookmarks Grid -->
  <div class="content">
    <div class="section-header">
      <Star size={13} class="star-icon" />
      <span>Quick Launch</span>
    </div>

    <div class="bm-grid">
      {#each bookmarks as bm (bm.url)}
        <div class="bm-card" in:fade={{ duration: 200 }}>
          <button class="bm-main" on:click={() => openUrl(bm.url)} data-testid="button-open-{bm.url}">
            <div class="bm-emoji">{bm.emoji}</div>
            <div class="bm-title">{bm.title}</div>
            <div class="bm-url">{bm.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}</div>
          </button>
          <button class="bm-remove" on:click={() => removeBookmark(bm.url)} data-testid="button-remove-bm">
            <X size={11} />
          </button>
        </div>
      {/each}
    </div>

    {#if bookmarks.length === 0}
      <div class="empty-state">
        <Compass size={36} class="empty-icon" />
        <p>No bookmarks yet</p>
        <p class="empty-sub">Tap + to add your first DApp</p>
      </div>
    {/if}
  </div>

</div>

<!-- Add Bookmark Modal -->
{#if showAddModal}
  <div class="modal-overlay" on:click={() => showAddModal = false} in:fade={{ duration: 150 }} role="dialog">
    <div class="modal-card" on:click|stopPropagation in:fly={{ y: 60, duration: 250 }}>
      <h3 class="modal-title">Add Bookmark</h3>
      <div class="modal-fields">
        <input class="modal-input" placeholder="Emoji (optional)" bind:value={newEmoji} maxlength={2} data-testid="input-bm-emoji" />
        <input class="modal-input" placeholder="Title (optional)" bind:value={newTitle} data-testid="input-bm-title" />
        <input class="modal-input" placeholder="URL — e.g. uniswap.org" bind:value={newUrl} type="url" inputmode="url" data-testid="input-bm-url" />
      </div>
      <div class="modal-actions">
        <button class="modal-cancel" on:click={() => showAddModal = false} data-testid="button-modal-cancel">Cancel</button>
        <button class="modal-confirm" on:click={confirmAdd} data-testid="button-modal-confirm">Add</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .dapp-browser {
    display: flex;
    flex-direction: column;
    height: 100vh;
    background: #0A0E1A;
    overflow: hidden;
  }

  /* ─── Header ─── */
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px 10px;
    background: rgba(10, 14, 26, 0.97);
    border-bottom: 1px solid rgba(255, 215, 0, 0.1);
    flex-shrink: 0;
  }
  .header-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 15px;
    font-weight: 700;
    color: #FFD700;
    letter-spacing: 0.04em;
  }
  .icon-btn {
    background: none;
    border: none;
    color: rgba(255, 255, 255, 0.7);
    padding: 6px;
    cursor: pointer;
    border-radius: 8px;
    display: flex;
    align-items: center;
  }
  .icon-btn.gold { color: rgba(255, 215, 0, 0.75); }
  .icon-btn:active { opacity: 0.5; }

  /* ─── Search Bar ─── */
  .search-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 14px;
    background: rgba(255, 255, 255, 0.02);
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    flex-shrink: 0;
  }
  :global(.search-icon) { color: rgba(255, 215, 0, 0.45); flex-shrink: 0; }
  .search-input {
    flex: 1;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 215, 0, 0.18);
    border-radius: 12px;
    padding: 10px 12px;
    color: #fff;
    font-size: 13px;
    outline: none;
    min-width: 0;
  }
  .search-input:focus { border-color: rgba(255, 215, 0, 0.5); }
  .clear-btn {
    background: none; border: none; color: rgba(255,255,255,0.35); cursor: pointer; padding: 4px; flex-shrink: 0;
  }
  .go-btn {
    background: linear-gradient(135deg, #FFD700, #FFA500);
    border: none;
    border-radius: 10px;
    padding: 9px 12px;
    color: #0A0E1A;
    cursor: pointer;
    flex-shrink: 0;
    display: flex;
    align-items: center;
  }
  .go-btn:active { opacity: 0.8; }

  /* ─── Notice ─── */
  .open-notice {
    text-align: center;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.25);
    padding: 6px 16px;
    background: rgba(255, 215, 0, 0.03);
    border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    flex-shrink: 0;
    letter-spacing: 0.02em;
  }

  /* ─── Content ─── */
  .content {
    flex: 1;
    overflow-y: auto;
    padding: 20px 16px 32px;
  }
  .section-header {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 700;
    color: rgba(255, 215, 0, 0.6);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 14px;
  }
  :global(.star-icon) { color: rgba(255, 215, 0, 0.6); }

  /* ─── Bookmarks Grid ─── */
  .bm-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }
  .bm-card {
    position: relative;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 215, 0, 0.1);
    border-radius: 16px;
    overflow: hidden;
    transition: border-color 0.2s ease;
  }
  .bm-card:active { border-color: rgba(255, 215, 0, 0.35); }
  .bm-main {
    width: 100%;
    padding: 16px 12px 12px;
    background: none;
    border: none;
    cursor: pointer;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .bm-emoji { font-size: 26px; line-height: 1; }
  .bm-title {
    font-size: 12px;
    font-weight: 700;
    color: rgba(255, 255, 255, 0.85);
    line-height: 1.3;
    word-break: break-word;
  }
  .bm-url {
    font-size: 10px;
    color: rgba(255, 255, 255, 0.3);
    word-break: break-all;
  }
  .bm-remove {
    position: absolute;
    top: 6px;
    right: 6px;
    background: rgba(255, 255, 255, 0.06);
    border: none;
    border-radius: 50%;
    width: 20px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: rgba(255, 255, 255, 0.3);
  }
  .bm-remove:active { background: rgba(255, 60, 60, 0.2); color: #ff6b6b; }

  /* ─── Empty State ─── */
  .empty-state {
    text-align: center;
    padding: 60px 20px;
    color: rgba(255, 255, 255, 0.3);
  }
  :global(.empty-icon) { color: rgba(255, 215, 0, 0.2); margin-bottom: 12px; }
  .empty-state p { margin: 4px 0; font-size: 14px; }
  .empty-sub { font-size: 12px; }

  /* ─── Add Bookmark Modal ─── */
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.7);
    display: flex;
    align-items: flex-end;
    z-index: 999;
  }
  .modal-card {
    width: 100%;
    background: #12162A;
    border-top: 1px solid rgba(255, 215, 0, 0.2);
    border-radius: 20px 20px 0 0;
    padding: 24px 20px 40px;
  }
  .modal-title {
    font-size: 16px;
    font-weight: 700;
    color: #FFD700;
    margin: 0 0 18px;
    text-align: center;
  }
  .modal-fields { display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px; }
  .modal-input {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    padding: 12px 14px;
    color: #fff;
    font-size: 14px;
    outline: none;
    width: 100%;
    box-sizing: border-box;
  }
  .modal-input:focus { border-color: rgba(255, 215, 0, 0.4); }
  .modal-actions { display: flex; gap: 10px; }
  .modal-cancel, .modal-confirm {
    flex: 1;
    padding: 14px;
    border-radius: 12px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    border: none;
  }
  .modal-cancel { background: rgba(255, 255, 255, 0.07); color: rgba(255,255,255,0.6); }
  .modal-confirm { background: linear-gradient(135deg, #FFD700, #FFA500); color: #0A0E1A; }
  .modal-confirm:active { opacity: 0.85; }
</style>
