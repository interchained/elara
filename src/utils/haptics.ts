// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

const isNative = Capacitor.isNativePlatform();

export const haptics = {
  async light() {
    if (isNative) {
      await Haptics.impact({ style: ImpactStyle.Light });
    } else if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(10);
    }
  },
  
  async medium() {
    if (isNative) {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } else if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(20);
    }
  },
  
  async heavy() {
    if (isNative) {
      await Haptics.impact({ style: ImpactStyle.Heavy });
    } else if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(30);
    }
  },
  
  async success() {
    if (isNative) {
      await Haptics.notification({ type: NotificationType.Success });
    } else if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([10, 50, 10]);
    }
  },
  
  async error() {
    if (isNative) {
      await Haptics.notification({ type: NotificationType.Error });
    } else if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([20, 30, 20, 30, 20]);
    }
  },
  
  async notification() {
    if (isNative) {
      await Haptics.notification({ type: NotificationType.Warning });
    } else if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([15, 30, 15]);
    }
  }
};
