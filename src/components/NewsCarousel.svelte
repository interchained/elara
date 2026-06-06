<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { ChevronLeft, ChevronRight, Search, Eye, Heart, X } from 'lucide-svelte';
  import { Browser } from '@capacitor/browser';

  async function openArticle(slug: string) {
    const url = `https://earn.interchained.org/news/post/${slug}`;
    try {
      await Browser.open({ url, presentationStyle: 'popover' });
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  const API = 'https://ix-api.interchained.org/api/inews/blog/posts';
  const INEWS_LOGO = 'https://earn.interchained.org/inews-full-logo.png';
  const PAGE_SIZE = 3;
  const ROTATION_MS = 6660;

  type Post = {
    id: string;
    slug: string;
    title: string;
    content: string;
    category: string;
    author: string;
    views: string;
    likes: string;
    published_at: string;
    featured: string;
  };

  let posts: Post[] = [];
  let loading = true;
  let failed = false;
  let searchQuery = '';
  let searchOpen = false;
  let page = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let progressWidth = 0;
  let progressTimer: ReturnType<typeof setInterval> | null = null;

  $: filtered = searchQuery.trim()
    ? posts.filter(p =>
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.content.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : posts;

  $: totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  $: visible = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  $: if (page >= totalPages && totalPages > 0) page = 0;

  function prev() {
    page = page === 0 ? totalPages - 1 : page - 1;
    resetTimer();
  }

  function next() {
    page = page === totalPages - 1 ? 0 : page + 1;
    resetTimer();
  }

  function goPage(i: number) {
    page = i;
    resetTimer();
  }

  function resetTimer() {
    if (timer) clearInterval(timer);
    if (progressTimer) clearInterval(progressTimer);
    progressWidth = 0;
    startTimers();
  }

  function startTimers() {
    const steps = 100;
    const stepMs = ROTATION_MS / steps;
    progressTimer = setInterval(() => {
      progressWidth += 100 / steps;
      if (progressWidth >= 100) progressWidth = 100;
    }, stepMs);
    timer = setInterval(() => {
      page = (page + 1) % (totalPages || 1);
      progressWidth = 0;
    }, ROTATION_MS);
  }

  function timeAgo(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    if (d > 0) return `${d}d ago`;
    if (h > 0) return `${h}h ago`;
    if (m > 0) return `${m}m ago`;
    return 'just now';
  }

  function excerpt(content: string, len = 80): string {
    return content.replace(/[#*_~`\[\]]/g, '').replace(/\n/g, ' ').trim().slice(0, len) + '…';
  }

  function categoryColor(cat: string): string {
    const c = cat.toLowerCase();
    if (c.includes('crypto') || c.includes('bitcoin') || c.includes('btc')) return '#F7931A';
    if (c.includes('defi'))     return '#00CFFF';
    if (c.includes('research')) return '#A855F7';
    if (c.includes('news'))     return '#00C896';
    if (c.includes('web3'))     return '#6366F1';
    return '#FFD700';
  }

  async function fetchPosts(attempt = 1) {
    try {
      const res = await fetch(`${API}?limit=30`);
      const json = await res.json();
      if (json.success && json.posts?.length) {
        posts = json.posts;
        loading = false;
        failed = false;
        startTimers();
      } else {
        throw new Error('empty');
      }
    } catch {
      if (attempt < 4) {
        setTimeout(() => fetchPosts(attempt + 1), attempt * 2000);
      } else {
        loading = false;
        failed = true;
      }
    }
  }

  onMount(() => { fetchPosts(); });

  onDestroy(() => {
    if (timer) clearInterval(timer);
    if (progressTimer) clearInterval(progressTimer);
  });
</script>

<section class="news-section">

  <!-- Header -->
  <div class="news-header">
    <div class="brand">
      <img src={INEWS_LOGO} alt="iNEWS" class="inews-logo" />
      <span class="brand-tag">Community Feed</span>
    </div>
    <div class="header-right">
      {#if searchOpen}
        <div class="search-wrap">
          <Search size={13} strokeWidth={2.5} class="search-icon-inner" />
          <!-- svelte-ignore a11y-autofocus -->
          <input
            class="search-input"
            type="text"
            placeholder="Search articles…"
            bind:value={searchQuery}
            autofocus
          />
          <button class="search-close" on:click={() => { searchOpen = false; searchQuery = ''; }}>
            <X size={13} strokeWidth={2.5} />
          </button>
        </div>
      {:else}
        <button class="icon-btn" on:click={() => searchOpen = true} data-testid="news-search-open">
          <Search size={16} strokeWidth={2} />
        </button>
      {/if}
    </div>
  </div>

  <!-- Progress bar -->
  <div class="progress-bar">
    <div class="progress-fill" style="width: {progressWidth}%"></div>
  </div>

  <!-- Cards -->
  <div class="cards">
    {#if loading}
      {#each [0,1,2] as _}
        <div class="card skeleton">
          <div class="sk-line sk-title"></div>
          <div class="sk-line sk-meta"></div>
          <div class="sk-line sk-excerpt"></div>
        </div>
      {/each}
    {:else if failed}
      <button class="retry-btn" on:click={() => { loading = true; failed = false; fetchPosts(); }}>
        Tap to reload feed
      </button>
    {:else if visible.length === 0}
      <div class="empty">No articles found</div>
    {:else}
      {#each visible as post (post.id)}
        <button
          class="card"
          on:click={() => openArticle(post.slug)}
          data-testid="news-card-{post.id}"
        >
          <div class="card-accent" style="background: {categoryColor(post.category)}"></div>
          <div class="card-body">
            <div class="card-top">
              <span class="cat-pill" style="color: {categoryColor(post.category)}; border-color: {categoryColor(post.category)}40;">
                {post.category}
              </span>
              <span class="card-time">{timeAgo(post.published_at)}</span>
            </div>
            <div class="card-title">{post.title}</div>
            <div class="card-excerpt">{excerpt(post.content)}</div>
            <div class="card-footer">
              <span class="card-author">@{post.author}</span>
              <div class="card-stats">
                <span class="stat"><Eye size={11} strokeWidth={2} />{post.views}</span>
                <span class="stat"><Heart size={11} strokeWidth={2} />{post.likes}</span>
              </div>
            </div>
          </div>
        </button>
      {/each}
    {/if}
  </div>

  <!-- Navigation -->
  {#if !loading && !failed && totalPages > 1}
    <div class="nav-row">
      <button class="nav-arrow" on:click={prev} data-testid="news-prev">
        <ChevronLeft size={16} strokeWidth={2.5} />
      </button>

      <div class="dots">
        {#each Array(Math.min(totalPages, 7)) as _, i}
          <button
            class="dot"
            class:active={i === page}
            on:click={() => goPage(i)}
            data-testid="news-dot-{i}"
          ></button>
        {/each}
      </div>

      <button class="nav-arrow" on:click={next} data-testid="news-next">
        <ChevronRight size={16} strokeWidth={2.5} />
      </button>
    </div>
  {/if}

</section>

<style>
  .news-section {
    margin: 0 0 28px 0;
  }

  /* ── Header ── */
  .news-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 16px 10px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .inews-logo {
    height: 22px;
    width: auto;
    object-fit: contain;
    filter: drop-shadow(0 0 6px rgba(255,215,0,0.25));
  }
  .brand-tag {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    color: rgba(255,215,0,0.45);
    border-left: 1px solid rgba(255,215,0,0.2);
    padding-left: 8px;
  }
  .header-right {
    display: flex;
    align-items: center;
  }
  .icon-btn {
    background: none;
    border: none;
    color: rgba(255,255,255,0.4);
    cursor: pointer;
    padding: 4px;
    display: flex;
    align-items: center;
    transition: color 0.2s;
  }
  .icon-btn:hover { color: rgba(255,215,0,0.8); }

  /* Search */
  .search-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(255,255,255,0.05);
    border: 1px solid rgba(255,215,0,0.20);
    border-radius: 10px;
    padding: 5px 10px;
  }
  .search-wrap :global(.search-icon-inner) {
    color: rgba(255,215,0,0.5);
    flex-shrink: 0;
  }
  .search-input {
    background: none;
    border: none;
    outline: none;
    color: rgba(255,255,255,0.85);
    font-size: 12px;
    font-family: inherit;
    width: 140px;
  }
  .search-input::placeholder { color: rgba(255,255,255,0.25); }
  .search-close {
    background: none;
    border: none;
    color: rgba(255,255,255,0.35);
    cursor: pointer;
    padding: 0;
    display: flex;
    flex-shrink: 0;
  }

  /* ── Progress bar ── */
  .progress-bar {
    height: 2px;
    background: rgba(255,255,255,0.04);
    margin: 0 16px 10px;
    border-radius: 2px;
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    background: linear-gradient(to right, rgba(255,215,0,0.5), rgba(255,215,0,0.9));
    border-radius: 2px;
    transition: width 0.3s linear;
  }

  /* ── Cards ── */
  .cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 16px;
  }

  .card {
    position: relative;
    display: flex;
    width: 100%;
    padding: 0;
    font: inherit;
    text-align: left;
    background:
      radial-gradient(ellipse at 80% 0%, rgba(255,215,0,0.04) 0%, transparent 60%),
      rgba(8, 8, 20, 0.85);
    border: 1px solid rgba(255,215,0,0.10);
    border-radius: 14px;
    overflow: hidden;
    color: inherit;
    cursor: pointer;
    transition: border-color 0.2s ease, transform 0.15s ease;
    -webkit-tap-highlight-color: transparent;
  }
  .card:active { transform: scale(0.98); border-color: rgba(255,215,0,0.25); }

  /* Colored left accent bar */
  .card-accent {
    width: 3px;
    flex-shrink: 0;
    opacity: 0.75;
  }

  .card-body {
    flex: 1;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .cat-pill {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    border: 1px solid;
    border-radius: 6px;
    padding: 1px 6px;
    line-height: 1.6;
    flex-shrink: 0;
  }

  .card-time {
    font-size: 10px;
    color: rgba(255,255,255,0.28);
    margin-left: auto;
    white-space: nowrap;
  }

  .card-title {
    font-size: 13px;
    font-weight: 700;
    color: rgba(255,255,255,0.90);
    line-height: 1.35;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    letter-spacing: 0.1px;
  }

  .card-excerpt {
    font-size: 11px;
    color: rgba(255,255,255,0.38);
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .card-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 2px;
  }

  .card-author {
    font-size: 10px;
    color: rgba(255,215,0,0.55);
    font-weight: 600;
    letter-spacing: 0.2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 120px;
  }

  .card-stats {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }
  .stat {
    display: flex;
    align-items: center;
    gap: 3px;
    font-size: 10px;
    color: rgba(255,255,255,0.28);
  }

  /* Skeleton */
  .skeleton {
    pointer-events: none;
    min-height: 76px;
    border-color: rgba(255,255,255,0.05) !important;
  }
  .sk-line {
    border-radius: 6px;
    background: linear-gradient(
      90deg,
      rgba(255,255,255,0.04) 0%,
      rgba(255,255,255,0.08) 50%,
      rgba(255,255,255,0.04) 100%
    );
    background-size: 200% 100%;
    animation: sk-shimmer 1.5s ease-in-out infinite;
    margin: 8px 12px;
  }
  .sk-title   { height: 14px; width: 75%; }
  .sk-meta    { height: 10px; width: 45%; margin-top: 6px; }
  .sk-excerpt { height: 10px; width: 88%; margin-top: 4px; }
  @keyframes sk-shimmer {
    0%   { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  /* Empty / retry states */
  .empty {
    padding: 24px;
    text-align: center;
    color: rgba(255,255,255,0.25);
    font-size: 13px;
  }
  .retry-btn {
    display: block;
    width: 100%;
    padding: 20px;
    background: none;
    border: 1px dashed rgba(255,215,0,0.15);
    border-radius: 14px;
    color: rgba(255,215,0,0.45);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.5px;
    cursor: pointer;
    font-family: inherit;
    transition: border-color 0.2s, color 0.2s;
  }
  .retry-btn:active {
    border-color: rgba(255,215,0,0.35);
    color: rgba(255,215,0,0.75);
  }

  /* ── Navigation row ── */
  .nav-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 10px 16px 0;
  }

  .nav-arrow {
    background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,215,0,0.15);
    border-radius: 10px;
    color: rgba(255,215,0,0.7);
    cursor: pointer;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.2s ease, border-color 0.2s ease;
    flex-shrink: 0;
  }
  .nav-arrow:active {
    background: rgba(255,215,0,0.08);
    border-color: rgba(255,215,0,0.35);
  }

  .dots {
    display: flex;
    gap: 5px;
    align-items: center;
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 3px;
    background: rgba(255,255,255,0.15);
    border: none;
    cursor: pointer;
    transition: background 0.25s ease, width 0.25s ease;
    padding: 0;
  }
  .dot.active {
    background: #FFD700;
    width: 18px;
    box-shadow: 0 0 6px rgba(255,215,0,0.6);
  }
</style>
