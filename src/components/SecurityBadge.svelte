<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  export let type: 'connected' | 'secured' | 'verified' | 'warning' = 'secured';
  export let pulse: boolean = false;
  
  const badges = {
    connected: {
      icon: '🟢',
      text: 'Connected',
      color: 'var(--success)'
    },
    secured: {
      icon: '🔒',
      text: 'Secured',
      color: 'var(--success)'
    },
    verified: {
      icon: '✓',
      text: 'Verified',
      color: 'var(--accent)'
    },
    warning: {
      icon: '⚠️',
      text: 'Check Connection',
      color: 'var(--warning)'
    }
  };
  
  $: badge = badges[type];
</script>

<div class="security-badge {pulse ? 'pulse' : ''}" data-testid="badge-{type}">
  <span class="badge-icon">{badge.icon}</span>
  <span class="badge-text" style="color: {badge.color}">{badge.text}</span>
</div>

<style>
  .security-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 20px;
    font-size: 12px;
    font-weight: 600;
  }
  
  .security-badge.pulse {
    animation: pulse 2s ease-in-out infinite;
  }
  
  @keyframes pulse {
    0%, 100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.8;
      transform: scale(0.98);
    }
  }
  
  .badge-icon {
    font-size: 14px;
    line-height: 1;
  }
  
  .badge-text {
    line-height: 1;
  }
</style>
