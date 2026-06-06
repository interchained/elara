// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { cubicOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';

export function slideIn(node: Element, { delay = 0, duration = 300 }): TransitionConfig {
  return {
    delay,
    duration,
    css: (t) => {
      const eased = cubicOut(t);
      return `
        transform: translateX(${(1 - eased) * 100}%);
        opacity: ${eased};
      `;
    }
  };
}

export function slideOut(node: Element, { delay = 0, duration = 300 }): TransitionConfig {
  return {
    delay,
    duration,
    css: (t) => {
      const eased = cubicOut(t);
      return `
        transform: translateX(${-(1 - eased) * 100}%);
        opacity: ${eased};
      `;
    }
  };
}

export function fadeScale(node: Element, { delay = 0, duration = 300 }): TransitionConfig {
  return {
    delay,
    duration,
    css: (t) => {
      const eased = cubicOut(t);
      return `
        transform: scale(${0.95 + (eased * 0.05)});
        opacity: ${eased};
      `;
    }
  };
}

export function slideUp(node: Element, { delay = 0, duration = 300 }): TransitionConfig {
  return {
    delay,
    duration,
    css: (t) => {
      const eased = cubicOut(t);
      return `
        transform: translateY(${(1 - eased) * 20}px);
        opacity: ${eased};
      `;
    }
  };
}
