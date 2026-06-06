// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * RevenueCat Service
 * Handles Google Play Billing for Premium Subscriptions
 */

import {
  Purchases,
  LOG_LEVEL,
} from "@revenuecat/purchases-capacitor";
import { WalletStorageService } from "../utils/walletStorage";
import { SUBSCRIPTION_PRICING, PACKAGE_NAME } from "../utils/constants";

export interface SubscriptionStatus {
  isPremium: boolean;
  productId?: string;
  expirationDate?: number;
  willRenew?: boolean;
  subscriptionType?: "monthly" | "annual";
}

/**
 * Minimal local typings for RevenueCat responses
 * (we only model what Elara actually uses)
 */
interface RCPremiumEntitlement {
  productIdentifier?: string;
  expirationDate?: string | null;
  willRenew?: boolean;
}

interface RCEntitlements {
  active?: {
    [key: string]: RCPremiumEntitlement;
  };
}

export interface RCCustomerInfo {
  activeSubscriptions?: string[];
  entitlements?: RCEntitlements;
  // allow extra fields without complaining
  [key: string]: any;
}

/**
 * RevenueCat Package Type
 * SDK doesn't export this type, so we define minimal interface
 */
export interface RCPurchasesPackage {
  identifier: string;
  packageType?: string;
  product?: any;
  offeringIdentifier?: string;
  presentedOfferingContext?: any;
  // Allow other fields from SDK
  [key: string]: any;
}

class RevenueCatService {
  private initialized = false;

  /**
   * Get the correct API key based on platform
   */
  private getApiKey(): string {
    // Detect platform (iOS vs Android)
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    
    if (isIOS) {
      return (import.meta as any).env?.VITE_REVENUECAT_IOS_KEY || "";
    } else {
      return (import.meta as any).env?.VITE_REVENUECAT_ANDROID_KEY || "";
    }
  }

  /**
   * Initialize RevenueCat SDK
   * Call this once on app startup
   */
  async initialize(userId?: string): Promise<void> {
    if (this.initialized) {
      console.log("🔄 RevenueCat already initialized");
      return;
    }

    // Get platform-specific API key
    const API_KEY = this.getApiKey();
    const platform = /iPad|iPhone|iPod/.test(navigator.userAgent) ? "iOS" : "Android";

    // Validate API key
    if (!API_KEY) {
      console.error(`❌ RevenueCat ${platform} API key not configured`);
      throw new Error(
        `RevenueCat API key not found. Please set VITE_REVENUECAT_${platform.toUpperCase()}_KEY environment variable.`,
      );
    }

    try {
      // Enable debug logging in development
      await Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG });

      // Configure RevenueCat
      await Purchases.configure({
        apiKey: API_KEY,
        appUserID: userId || undefined, // Use wallet ID as user ID
      });

      this.initialized = true;
      console.log("✅ RevenueCat initialized successfully");
    } catch (error) {
      console.error("❌ RevenueCat initialization failed:", error);
      throw new Error("Failed to initialize subscription service");
    }
  }

  /**
   * Get available subscription offerings
   */
  async getOfferings(): Promise<any> {
    try {
      const result = await Purchases.getOfferings();
      console.log("📦 Available offerings:", result);
      // Some SDK versions return { offerings }, some return offerings directly
      // This keeps us safe either way.
      return (result as any).offerings || result;
    } catch (error) {
      console.error("❌ Failed to fetch offerings:", error);
      return null;
    }
  }

  /**
   * Purchase a subscription package
   */
  async purchasePackage(pkg: RCPurchasesPackage): Promise<{
    success: boolean;
    customerInfo?: RCCustomerInfo;
    error?: string;
  }> {
    try {
      console.log("💳 Purchasing package:", pkg.identifier);

      const { customerInfo} = (await Purchases.purchasePackage({
        aPackage: pkg as any,
      })) as { customerInfo: RCCustomerInfo };

      console.log("✅ Purchase successful:", customerInfo);

      // Update local storage with premium status
      await this.syncPremiumStatus(customerInfo);

      return { success: true, customerInfo };
    } catch (error: any) {
      console.error("❌ Purchase failed:", error);

      // Handle user cancellation gracefully
      if (error.code === "1" || error.message?.includes("cancelled")) {
        return { success: false, error: "cancelled" };
      }

      return { success: false, error: error.message || "Purchase failed" };
    }
  }

  /**
   * Restore previous purchases
   */
  async restorePurchases(): Promise<{
    success: boolean;
    customerInfo?: RCCustomerInfo;
  }> {
    try {
      console.log("🔄 Restoring purchases...");

      const { customerInfo } = (await Purchases.restorePurchases()) as {
        customerInfo: RCCustomerInfo;
      };

      await this.syncPremiumStatus(customerInfo);

      return { success: true, customerInfo };
    } catch (error) {
      console.error("❌ Restore failed:", error);
      return { success: false };
    }
  }

  /**
   * Get current subscription status
   */
  async getSubscriptionStatus(): Promise<SubscriptionStatus> {
    try {
      const { customerInfo } = (await Purchases.getCustomerInfo()) as {
        customerInfo: RCCustomerInfo;
      };

      const isPremium = this.isPremiumActive(customerInfo);

      if (!isPremium) {
        return { isPremium: false };
      }

      // Get active subscription details
      const activeSubscriptions = customerInfo.activeSubscriptions || [];
      const productId = activeSubscriptions[0];

      // Get entitlement info
      const entitlements = customerInfo.entitlements?.active;
      const premiumEntitlement = entitlements?.["premium"];

      const expirationDate = premiumEntitlement?.expirationDate
        ? new Date(premiumEntitlement.expirationDate).getTime()
        : undefined;

      const willRenew = premiumEntitlement?.willRenew || false;

      // Determine subscription type from product ID
      let subscriptionType: "monthly" | "annual" | undefined;
      if (productId) {
        const id = productId.toLowerCase();
        if (id.includes("monthly") || id.includes("month")) {
          subscriptionType = "monthly";
        } else if (
          id.includes("annual") ||
          id.includes("year") ||
          id.includes("yearly")
        ) {
          subscriptionType = "annual";
        }
      }

      return {
        isPremium,
        productId,
        expirationDate,
        willRenew,
        subscriptionType,
      };
    } catch (error) {
      console.error("❌ Failed to get subscription status:", error);
      return { isPremium: false };
    }
  }

  /**
   * Check if user has active premium subscription
   */
  private isPremiumActive(customerInfo: RCCustomerInfo): boolean {
    const entitlements = customerInfo.entitlements?.active;
    return entitlements?.["premium"] !== undefined;
  }

  /**
   * Sync premium status to local wallet storage
   */
  private async syncPremiumStatus(customerInfo: RCCustomerInfo): Promise<void> {
    const isPremium = this.isPremiumActive(customerInfo);

    let subscriptionType: "monthly" | "annual" | undefined;
    let subscriptionExpiry: number | undefined;
    let subscriptionProductId: string | undefined;

    if (isPremium) {
      const entitlement = customerInfo.entitlements?.active?.["premium"];
      if (entitlement) {
        // Store product identifier
        subscriptionProductId = entitlement.productIdentifier;

        // Determine type from product identifier
        const productId = (entitlement.productIdentifier || "").toLowerCase();
        if (productId.includes("monthly") || productId.includes("month")) {
          subscriptionType = "monthly";
        } else if (
          productId.includes("annual") ||
          productId.includes("year") ||
          productId.includes("yearly")
        ) {
          subscriptionType = "annual";
        }

        // Get expiration date
        if (entitlement.expirationDate) {
          subscriptionExpiry = new Date(entitlement.expirationDate).getTime();
        }
      }
    }

    // Update wallet storage with all parameters
    await WalletStorageService.updatePremiumStatus(
      isPremium,
      subscriptionType,
      subscriptionExpiry,
      subscriptionProductId,
    );

    console.log("💾 Premium status synced to storage:", {
      isPremium,
      subscriptionType,
      subscriptionExpiry,
      subscriptionProductId,
    });
  }

  /**
   * Open subscription management (Google Play)
   */
  async openManageSubscriptions(): Promise<void> {
    try {
      const url = `https://play.google.com/store/account/subscriptions?package=${PACKAGE_NAME}`;
      console.log("🔗 Opening subscription management:", url);
      // In Capacitor, a native browser plugin is usually better,
      // but this still works inside WebView / web.
      window.open(url, "_system");
    } catch (error) {
      console.error("❌ Failed to open subscription management:", error);
    }
  }

  /**
   * Identify user (optional - for analytics)
   */
  async identifyUser(userId: string): Promise<void> {
    try {
      await Purchases.logIn({ appUserID: userId });
      console.log("👤 User identified:", userId);
    } catch (error) {
      console.error("❌ Failed to identify user:", error);
    }
  }

  /**
   * Anonymous logout (optional)
   */
  async logout(): Promise<void> {
    try {
      await Purchases.logOut();
      console.log("👋 User logged out from RevenueCat");
    } catch (error) {
      console.error("❌ Failed to logout:", error);
    }
  }
}

export const revenueCatService = new RevenueCatService();
