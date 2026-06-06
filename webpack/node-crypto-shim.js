// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// Node crypto shim for mobile - provides webcrypto polyfill
// Required by @noble/hashes which expects node:crypto.webcrypto

const cryptoBrowserify = require('crypto-browserify');

// Re-export everything from crypto-browserify
module.exports = cryptoBrowserify;

// Add webcrypto export for @noble/hashes
// Use global crypto if available (modern browsers/React Native with polyfill)
// Otherwise provide minimal stub that lets @noble/hashes fall back to pure JS
if (typeof globalThis !== 'undefined' && globalThis.crypto) {
  module.exports.webcrypto = globalThis.crypto;
} else if (typeof window !== 'undefined' && window.crypto) {
  module.exports.webcrypto = window.crypto;
} else {
  // Minimal stub - @noble/hashes will detect this and use pure JS fallback
  module.exports.webcrypto = {
    getRandomValues: function(arr) {
      // Fallback to crypto-browserify's randomBytes
      const bytes = cryptoBrowserify.randomBytes(arr.length);
      for (let i = 0; i < arr.length; i++) {
        arr[i] = bytes[i];
      }
      return arr;
    },
    subtle: null // @noble/hashes checks for this and falls back
  };
}
