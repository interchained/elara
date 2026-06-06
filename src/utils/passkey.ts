// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Biometric Authentication — Direct Capacitor native bridge
 *
 * Calls the native Swift `BiometricAuthNative` plugin directly via @capacitor/core
 * registerPlugin(), bypassing the @aparajita/capacitor-biometric-auth JavaScript
 * entirely (which has a TDZ bundling issue in its class hierarchy).
 *
 * The native Swift/Kotlin code is still compiled into the app via CocoaPods —
 * only the broken JS wrapper is skipped.
 *
 * BiometryType values: 0=none, 1=touchId, 2=faceId,
 *   3=fingerprintAuthentication, 4=faceAuthentication, 5=irisAuthentication
 */

import { registerPlugin, Capacitor } from '@capacitor/core';

const ENABLED_KEY = 'elara_passkey_enabled';

// ── BiometryType constants (mirrors the plugin's enum) ──────────────────────
const BiometryType = {
  none:                    0,
  touchId:                 1,
  faceId:                  2,
  fingerprintAuthentication: 3,
  faceAuthentication:      4,
  irisAuthentication:      5,
} as const;

// ── Direct bridge to the native plugin ──────────────────────────────────────
interface CheckBiometryResult {
  isAvailable:             boolean;
  biometryType:            number;
  reason:                  string;
  code:                    string;
}

interface AuthenticateOptions {
  reason:               string;
  cancelTitle?:         string;
  allowDeviceCredential?: boolean;
}

const NativeBiometrics = registerPlugin<{
  checkBiometry:        () => Promise<CheckBiometryResult>;
  internalAuthenticate: (options: AuthenticateOptions) => Promise<void>;
}>('BiometricAuthNative');

// ── Public types ────────────────────────────────────────────────────────────
export interface BiometryStatus {
  available:   boolean;
  biometryType: number;
  reason:      string;
  code:        string;
  error:       string;
}

// ── PasskeyService ───────────────────────────────────────────────────────────
export class PasskeyService {
  /**
   * Full diagnostic — returns all fields from the native plugin.
   */
  static async getBiometryStatus(): Promise<BiometryStatus> {
    if (!Capacitor.isNativePlatform()) {
      return { available: false, biometryType: 0, reason: 'Not native platform', code: '', error: '' };
    }
    try {
      const result = await NativeBiometrics.checkBiometry();
      return {
        available:    result.isAvailable,
        biometryType: result.biometryType,
        reason:       result.reason ?? '',
        code:         result.code ?? '',
        error:        '',
      };
    } catch (err: any) {
      return { available: false, biometryType: 0, reason: '', code: '', error: err?.message ?? String(err) };
    }
  }

  /**
   * True if Face ID / Touch ID / Fingerprint is available and enrolled.
   */
  static async isPlatformAuthenticatorAvailable(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const result = await NativeBiometrics.checkBiometry();
      return result.isAvailable;
    } catch {
      return false;
    }
  }

  /**
   * Verify biometrics are enrolled, prompt once to confirm, then save the flag.
   */
  static async registerPasskey(_username: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      throw new Error('Biometrics not supported outside the native app');
    }
    const result = await NativeBiometrics.checkBiometry();
    if (!result.isAvailable) {
      throw new Error('No biometrics enrolled. Please set up Face ID or Touch ID in iOS Settings first.');
    }
    await NativeBiometrics.internalAuthenticate({
      reason:               'Confirm your identity to enable biometric unlock',
      cancelTitle:          'Cancel',
      allowDeviceCredential: false,
    });
    localStorage.setItem(ENABLED_KEY, 'true');
  }

  /**
   * Prompt biometrics to unlock. Returns true on success, throws on failure/cancel.
   */
  static async authenticateWithPasskey(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      throw new Error('Biometrics not supported outside the native app');
    }
    if (!this.isPasskeyEnabled()) {
      throw new Error('Biometric unlock is not enabled');
    }
    await NativeBiometrics.internalAuthenticate({
      reason:               'Unlock Elara Wallet',
      cancelTitle:          'Use PIN Instead',
      allowDeviceCredential: false,
    });
    return true;
  }

  static isPasskeyEnabled(): boolean {
    return localStorage.getItem(ENABLED_KEY) === 'true';
  }

  static disablePasskey(): void {
    localStorage.removeItem(ENABLED_KEY);
  }

  /**
   * Human-readable biometry name — returns the type even when not enrolled,
   * so the Settings label reads "Face ID Unlock" rather than "Biometrics Unlock".
   */
  static async getBiometryName(): Promise<string | null> {
    if (!Capacitor.isNativePlatform()) return null;
    try {
      const result = await NativeBiometrics.checkBiometry();
      switch (result.biometryType) {
        case BiometryType.faceId:                    return 'Face ID';
        case BiometryType.touchId:                   return 'Touch ID';
        case BiometryType.faceAuthentication:        return 'Face Unlock';
        case BiometryType.fingerprintAuthentication: return 'Fingerprint';
        case BiometryType.irisAuthentication:        return 'Iris Scan';
        default:                                     return null;
      }
    } catch {
      return null;
    }
  }
}
