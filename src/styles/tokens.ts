// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * Elara Wallet Design Tokens
 * 
 * Premium banking-grade design system
 * Dark aesthetic with neon Interchain accents
 */

export const colors = {
  // Background layers (deep dark, premium feel)
  bg: {
    primary: '#0A0E1A',      // Deepest black - main background
    elevated: '#151B2B',     // Slightly elevated - cards, modals
    card: 'rgba(255, 255, 255, 0.05)',  // Glass effect
    input: 'rgba(255, 255, 255, 0.08)',  // Input fields
  },
  
  // Neon Interchain gradients (trust + innovation)
  gradient: {
    primary: 'linear-gradient(135deg, #00F0FF 0%, #0080FF 50%, #6B3AFF 100%)',
    accent: 'linear-gradient(135deg, #FF00E5 0%, #7B2FFF 100%)',
    success: 'linear-gradient(135deg, #00FF94 0%, #00D4AA 100%)',
    warning: 'linear-gradient(135deg, #FFB800 0%, #FF6B00 100%)',
    danger: 'linear-gradient(135deg, #FF3B5C 0%, #FF0080 100%)',
  },
  
  // Text hierarchy (bold, readable)
  text: {
    primary: '#FFFFFF',      // Primary text - pure white
    secondary: '#8E95A5',    // Secondary text - soft gray
    tertiary: '#4A5568',     // Tertiary text - subtle
    disabled: '#2D3748',     // Disabled state
  },
  
  // Semantic colors (human-friendly meanings)
  semantic: {
    success: '#00FF94',      // Green - growth, receive, positive
    warning: '#FFB800',      // Yellow - attention (not scary)
    danger: '#FF3B5C',       // Red - caution (not "error")
    info: '#00F0FF',         // Blue - neutral info
  },
  
  // Border colors (subtle depth)
  border: {
    default: 'rgba(255, 255, 255, 0.1)',
    focus: 'rgba(0, 240, 255, 0.3)',
    error: 'rgba(255, 59, 92, 0.3)',
  },
} as const;

export const typography = {
  // Font families (system fonts for performance)
  family: {
    primary: `-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif`,
    mono: `'SF Mono', 'Roboto Mono', 'Courier New', monospace`,
  },
  
  // Font sizes (clear hierarchy)
  size: {
    hero: '48px',      // Portfolio value - dominates screen
    h1: '32px',        // Screen titles
    h2: '24px',        // Card titles, asset amounts
    lg: '18px',        // Large body
    base: '16px',      // Body text
    sm: '14px',        // Supporting text
    xs: '12px',        // Captions, metadata
  },
  
  // Font weights (bold hierarchy)
  weight: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  
  // Line heights (readable, spacious)
  lineHeight: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.75,
  },
} as const;

export const spacing = {
  xs: '4px',
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  xxl: '48px',
  xxxl: '64px',
} as const;

export const borderRadius = {
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  full: '9999px',
} as const;

export const shadows = {
  // Neumorphic shadows (elevated, tangible)
  soft: '0 4px 12px rgba(0, 0, 0, 0.15)',
  medium: '0 8px 24px rgba(0, 0, 0, 0.25)',
  hard: '0 12px 40px rgba(0, 0, 0, 0.4)',
  
  // Glow effects (neon accents)
  glow: {
    primary: '0 0 20px rgba(0, 240, 255, 0.3)',
    success: '0 0 20px rgba(0, 255, 148, 0.3)',
    danger: '0 0 20px rgba(255, 59, 92, 0.3)',
  },
} as const;

export const animation = {
  // Timing functions (organic, natural)
  easing: {
    spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',      // Bouncy spring
    smooth: 'cubic-bezier(0.4, 0, 0.2, 1)',           // Smooth ease
    sharp: 'cubic-bezier(0.4, 0, 0.6, 1)',            // Sharp transition
  },
  
  // Durations (purposeful timing)
  duration: {
    instant: '0ms',       // Button press acknowledgment
    quick: '150ms',       // State changes, toggles
    natural: '300ms',     // Screen transitions, modals
    smooth: '600ms',      // Count-ups, complex animations
    ambient: '2000ms',    // Subtle pulses, glows
  },
} as const;

export const layout = {
  // Touch targets (accessible, comfortable)
  touchTarget: {
    min: '44px',          // Minimum tap target (iOS HIG)
    comfortable: '52px',  // Comfortable for primary actions
  },
  
  // Screen padding
  padding: {
    screen: spacing.lg,   // 24px screen edges
    section: spacing.md,  // 16px section padding
  },
  
  // Container widths (mobile-first)
  container: {
    mobile: '100%',
    tablet: '600px',
    desktop: '900px',
  },
} as const;

// Glass effect (frosted layers)
export const glass = {
  background: 'rgba(255, 255, 255, 0.05)',
  blur: '20px',
  border: 'rgba(255, 255, 255, 0.1)',
} as const;

// Z-index layers (organized stacking)
export const zIndex = {
  base: 0,
  dropdown: 100,
  sticky: 200,
  modal: 300,
  popover: 400,
  toast: 500,
} as const;

// Export all tokens
export const tokens = {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
  animation,
  layout,
  glass,
  zIndex,
} as const;

export default tokens;
