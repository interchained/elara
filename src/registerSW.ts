// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { Capacitor } from '@capacitor/core';

/**
 * Service Worker Registration
 * Note: Service Workers only work in web browsers, not in native Capacitor apps
 */

export async function registerServiceWorker() {
  // Skip Service Worker in native app (Capacitor)
  if (Capacitor.isNativePlatform()) {
    console.log('📱 Running in native app - Service Worker not needed');
    return;
  }

  // Only register in web browser
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/'
      });
      
      console.log('✅ Service Worker registered:', registration.scope);
      
      // Update on reload
      registration.addEventListener('updatefound', () => {
        console.log('🔄 Service Worker update found');
      });
      
      return registration;
    } catch (error) {
      console.error('❌ Service Worker registration failed:', error);
    }
  } else {
    console.warn('⚠️ Service Workers not supported');
  }
}
