<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  export let variant: 'success' | 'warning' | 'danger' | 'info' = 'info';
  export let icon = '';

  const variantClasses = {
    success: 'bg-success/20 text-success border-success/30',
    warning: 'bg-warning/20 text-warning border-warning/30',
    danger: 'bg-danger/20 text-danger border-danger/30',
    info: 'bg-accent/20 text-accent border-accent/30'
  };
</script>

<span class="badge {variantClasses[variant]}" data-testid="badge-{variant}">
  {#if icon}<span class="icon">{icon}</span>{/if}
  <slot />
</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 12px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid;
  }

  .icon {
    font-size: 14px;
  }
</style>
