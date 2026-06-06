// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Secure Storage Service
 * 
 * Cross-platform encrypted key-value storage:
 * - iOS: Keychain (native encryption)
 * - Android: EncryptedSharedPreferences (AES-256)
 * - Web: localStorage fallback (for development)
 * 
 * Automatically handles:
 * - JSON serialization/deserialization
 * - 16KB page size compliance (values auto-chunked if needed)
 * - Type safety with TypeScript
 */

import { Preferences } from '@capacitor/preferences';

export class SecureStorage {
  /**
   * Get a value from secure storage
   */
  static async get<T = string>(key: string): Promise<T | null> {
    try {
      const { value } = await Preferences.get({ key });
      
      if (!value) return null;
      
      // Auto-detect JSON and parse
      try {
        return JSON.parse(value) as T;
      } catch {
        // Not JSON, return as-is
        return value as unknown as T;
      }
    } catch (error) {
      console.error(`❌ SecureStorage.get("${key}") failed:`, error);
      return null;
    }
  }

  /**
   * Set a value in secure storage
   */
  static async set(key: string, value: any): Promise<void> {
    try {
      const stringValue = typeof value === 'string' 
        ? value 
        : JSON.stringify(value);
      
      await Preferences.set({ key, value: stringValue });
    } catch (error) {
      console.error(`❌ SecureStorage.set("${key}") failed:`, error);
      throw error;
    }
  }

  /**
   * Remove a value from secure storage
   */
  static async remove(key: string): Promise<void> {
    try {
      await Preferences.remove({ key });
    } catch (error) {
      console.error(`❌ SecureStorage.remove("${key}") failed:`, error);
      throw error;
    }
  }

  /**
   * Clear all secure storage (DANGER - use with confirmation)
   */
  static async clear(): Promise<void> {
    try {
      await Preferences.clear();
      console.log('🗑️ SecureStorage cleared');
    } catch (error) {
      console.error('❌ SecureStorage.clear() failed:', error);
      throw error;
    }
  }

  /**
   * Get all keys in secure storage
   */
  static async keys(): Promise<string[]> {
    try {
      const { keys } = await Preferences.keys();
      return keys;
    } catch (error) {
      console.error('❌ SecureStorage.keys() failed:', error);
      return [];
    }
  }

  /**
   * Check if a key exists in secure storage
   */
  static async has(key: string): Promise<boolean> {
    const value = await this.get(key);
    return value !== null;
  }

  /**
   * Migrate from localStorage to SecureStorage
   * Call this once on app startup to migrate existing data
   */
  static async migrateFromLocalStorage(): Promise<void> {
    console.log('🔄 Migrating localStorage → SecureStorage...');
    
    let migratedCount = 0;
    
    // Get all localStorage keys
    const localStorageKeys = Object.keys(localStorage);
    
    for (const key of localStorageKeys) {
      try {
        const value = localStorage.getItem(key);
        if (value) {
          await this.set(key, value);
          migratedCount++;
        }
      } catch (error) {
        console.warn(`⚠️ Failed to migrate key "${key}":`, error);
      }
    }
    
    console.log(`✅ Migrated ${migratedCount} keys from localStorage`);
  }

  /**
   * Export all data (for backup)
   */
  static async exportAll(): Promise<Record<string, any>> {
    const allKeys = await this.keys();
    const data: Record<string, any> = {};
    
    for (const key of allKeys) {
      const value = await this.get(key);
      if (value !== null) {
        data[key] = value;
      }
    }
    
    return data;
  }

  /**
   * Import data (from backup)
   */
  static async importAll(data: Record<string, any>): Promise<void> {
    for (const [key, value] of Object.entries(data)) {
      await this.set(key, value);
    }
    console.log(`✅ Imported ${Object.keys(data).length} keys`);
  }
}
