// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Session Store - Manages user session data (PIN, unlock status)
 * PIN is stored in-memory for the current session after unlock
 */

import { writable } from 'svelte/store';

interface SessionData {
  pin: string | null;
  isUnlocked: boolean;
}

function createSessionStore() {
  const { subscribe, set, update } = writable<SessionData>({
    pin: null,
    isUnlocked: false,
  });

  return {
    subscribe,

    /**
     * Set PIN and unlock session
     */
    unlock: (pin: string) => {
      update(state => ({
        ...state,
        pin,
        isUnlocked: true,
      }));
      console.log('🔓 Session unlocked with PIN');
    },

    /**
     * Lock session and clear PIN from memory
     */
    lock: () => {
      set({
        pin: null,
        isUnlocked: false,
      });
      console.log('🔒 Session locked, PIN cleared from memory');
    },

    /**
     * Get current PIN (returns null if locked)
     */
    getPin: (): Promise<string | null> => {
      return new Promise((resolve) => {
        let pin: string | null = null;
        const unsubscribe = subscribe(state => {
          pin = state.pin;
        });
        unsubscribe();
        resolve(pin);
      });
    },
  };
}

export const sessionStore = createSessionStore();
