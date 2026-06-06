// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { writable } from 'svelte/store';

export interface ToastMessage {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
  duration?: number;
}

function createToastStore() {
  const { subscribe, update } = writable<ToastMessage[]>([]);
  let nextId = 1;

  const show = (message: string, type: ToastMessage['type'] = 'info', duration: number = 3000) => {
    const id = nextId++;
    update(toasts => [...toasts, { id, message, type, duration }]);
    return id;
  };

  return {
    subscribe,
    show,
    success: (message: string, duration: number = 3000) => {
      return show(message, 'success', duration);
    },
    error: (message: string, duration: number = 3000) => {
      return show(message, 'error', duration);
    },
    info: (message: string, duration: number = 3000) => {
      return show(message, 'info', duration);
    },
    warning: (message: string, duration: number = 3000) => {
      return show(message, 'warning', duration);
    },
    remove: (id: number) => {
      update(toasts => toasts.filter(t => t.id !== id));
    }
  };
}

export const toastStore = createToastStore();
