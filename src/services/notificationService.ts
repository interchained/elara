// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export interface PriceAlertConfig {
  enabled: boolean;
  btcAbove: number | null;
  btcBelow: number | null;
  itcAbove: number | null;
  itcBelow: number | null;
  firedAlerts: Record<string, boolean>;
}

const STORAGE_KEY = 'elara_price_alerts';
const NOTIFICATIONS_ENABLED_KEY = 'elara_notifications_enabled';

class NotificationServiceClass {
  private initialized = false;
  private permissionGranted = false;

  async initialize(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      this.initialized = true;
      return;
    }

    try {
      if (!this.initialized) {
        await LocalNotifications.createChannel({
          id: 'price_alerts',
          name: 'Price Alerts',
          description: 'Cryptocurrency price threshold alerts',
          importance: 4,
          visibility: 1,
          sound: 'default',
          vibration: true
        });

        await LocalNotifications.createChannel({
          id: 'transactions',
          name: 'Transactions',
          description: 'Incoming and confirmed transaction alerts',
          importance: 5,
          visibility: 1,
          sound: 'default',
          vibration: true
        });
      }

      const permission = await LocalNotifications.checkPermissions();
      if (permission.display === 'granted') {
        this.permissionGranted = true;
      } else if (permission.display !== 'denied') {
        const request = await LocalNotifications.requestPermissions();
        this.permissionGranted = request.display === 'granted';
      } else {
        this.permissionGranted = false;
      }
    } catch (e) {
      // native plugin unavailable in web preview
    }

    this.initialized = true;
  }

  isEnabled(): boolean {
    return localStorage.getItem(NOTIFICATIONS_ENABLED_KEY) !== 'false';
  }

  setEnabled(enabled: boolean): void {
    localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, String(enabled));
  }

  getAlertConfig(): PriceAlertConfig {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return {
      enabled: true,
      btcAbove: null,
      btcBelow: null,
      itcAbove: null,
      itcBelow: null,
      firedAlerts: {}
    };
  }

  saveAlertConfig(config: PriceAlertConfig): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  }

  async notifyPriceAlert(coin: string, price: number, direction: 'above' | 'below'): Promise<void> {
    if (!this.isEnabled()) return;

    const arrow = direction === 'above' ? '📈' : '📉';
    const label = direction === 'above' ? 'rose above' : 'dropped below';
    const formattedPrice = coin === 'BTC'
      ? `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `$${price.toFixed(4)}`;

    const title = `${arrow} ${coin} Price Alert`;
    const body = `${coin} ${label} ${formattedPrice}`;

    await this.scheduleNotification(title, body, 'price_alerts');
  }

  private formatCoinAmount(coin: string, amount: number): string {
    return coin === 'BTC'
      ? `${amount.toFixed(8)} BTC`
      : `${amount.toFixed(8)} ITC`;
  }

  async notifyTransactionReceived(coin: string, amount: number): Promise<void> {
    if (!this.isEnabled()) return;

    const title = `💰 ${coin} Received`;
    const body = `You received ${this.formatCoinAmount(coin, amount)}`;

    await this.scheduleNotification(title, body, 'transactions');
  }

  async notifyTransactionConfirmed(coin: string, amount: number, type: 'sent' | 'received'): Promise<void> {
    if (!this.isEnabled()) return;

    const icon = type === 'sent' ? '✅' : '💰';
    const action = type === 'sent' ? 'sent' : 'received';
    const title = `${icon} ${coin} Transaction Confirmed`;
    const body = `Your ${action} transaction of ${this.formatCoinAmount(coin, amount)} has been confirmed on-chain`;

    await this.scheduleNotification(title, body, 'transactions');
  }

  private async scheduleNotification(title: string, body: string, channelId: string): Promise<void> {
    if (Capacitor.isNativePlatform() && this.permissionGranted) {
      try {
        await LocalNotifications.schedule({
          notifications: [{
            id: Date.now() % 2147483647,
            title,
            body,
            channelId,
            schedule: { at: new Date(Date.now() + 100) },
            sound: 'default',
            smallIcon: 'ic_stat_notify',
            largeIcon: 'ic_launcher'
          }]
        });
      } catch (e) {
        // fallback: silent
      }
    }
  }

  checkPriceAlerts(coin: 'BTC' | 'ITC', currentPrice: number): void {
    if (!this.isEnabled()) return;

    const config = this.getAlertConfig();
    if (!config.enabled) return;

    const aboveKey = coin === 'BTC' ? 'btcAbove' : 'itcAbove';
    const belowKey = coin === 'BTC' ? 'btcBelow' : 'itcBelow';
    const aboveTarget = config[aboveKey];
    const belowTarget = config[belowKey];

    const firedAboveKey = `${coin}_above`;
    const firedBelowKey = `${coin}_below`;

    let changed = false;

    if (aboveTarget !== null && aboveTarget > 0) {
      if (currentPrice >= aboveTarget && !config.firedAlerts[firedAboveKey]) {
        this.notifyPriceAlert(coin, currentPrice, 'above');
        config.firedAlerts[firedAboveKey] = true;
        changed = true;
      } else if (currentPrice < aboveTarget && config.firedAlerts[firedAboveKey]) {
        config.firedAlerts[firedAboveKey] = false;
        changed = true;
      }
    }

    if (belowTarget !== null && belowTarget > 0) {
      if (currentPrice <= belowTarget && !config.firedAlerts[firedBelowKey]) {
        this.notifyPriceAlert(coin, currentPrice, 'below');
        config.firedAlerts[firedBelowKey] = true;
        changed = true;
      } else if (currentPrice > belowTarget && config.firedAlerts[firedBelowKey]) {
        config.firedAlerts[firedBelowKey] = false;
        changed = true;
      }
    }

    if (changed) {
      this.saveAlertConfig(config);
    }
  }
}

export const NotificationService = new NotificationServiceClass();
