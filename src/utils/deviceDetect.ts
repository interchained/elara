// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
export const isAndroid: boolean = typeof navigator !== 'undefined'
  ? /android/i.test(navigator.userAgent)
  : false;

export const isLowEnd: boolean = (() => {
  if (!isAndroid) return false;
  const nav = navigator as any;
  const cores: number = nav.hardwareConcurrency ?? 4;
  const ram: number   = nav.deviceMemory     ?? 4;
  return cores <= 4 || ram <= 3;
})();

export const useAndroidLite: boolean = isLowEnd;

export const isFoldable: boolean = (() => {
  if (typeof window === 'undefined') return false;
  const w = window.screen?.width ?? window.innerWidth;
  const h = window.screen?.height ?? window.innerHeight;
  const ratio = Math.max(w, h) / Math.min(w, h);
  return isAndroid && (ratio < 1.4 || Math.min(w, h) > 600);
})();
