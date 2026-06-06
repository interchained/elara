// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// ✅ ECPair Wrapper for NativeScript Compatibility
// - Works with Array-returning ECC modules
// - Automatically converts Arrays to Buffers for bitcoinjs-lib
// - Drop-in replacement for ECPairFactory

const ECPairFactory = require('ecpair').ECPairFactory;

function ECPairFactoryWrapper(ecc) {
  const ECPair = ECPairFactory(ecc);
  
  // Helper to ensure Buffer type
  function ensureBuffer(data) {
    if (!data) return data;
    if (Buffer.isBuffer(data)) return data;
    if (Array.isArray(data)) return Buffer.from(data);
    if (data.length !== undefined) return Buffer.from(data);
    return data;
  }
  
  // Wrap ECPair instance to auto-convert publicKey/privateKey
  function wrapKeyPair(keyPair) {
    return new Proxy(keyPair, {
      get(target, prop) {
        const value = target[prop];
        
        // Auto-convert publicKey and privateKey to Buffer
        if (prop === 'publicKey' || prop === 'privateKey') {
          return ensureBuffer(value);
        }
        
        // Return original value for everything else
        return value;
      }
    });
  }
  
  // Return wrapped ECPair factory
  return {
    fromPrivateKey(privateKey, options) {
      const keyPair = ECPair.fromPrivateKey(ensureBuffer(privateKey), options);
      return wrapKeyPair(keyPair);
    },
    
    fromPublicKey(publicKey, options) {
      const keyPair = ECPair.fromPublicKey(ensureBuffer(publicKey), options);
      return wrapKeyPair(keyPair);
    },
    
    fromWIF(wif, network) {
      const keyPair = ECPair.fromWIF(wif, network);
      return wrapKeyPair(keyPair);
    },
    
    makeRandom(options) {
      const keyPair = ECPair.makeRandom(options);
      return wrapKeyPair(keyPair);
    },
  };
}

module.exports = { ECPairFactory: ECPairFactoryWrapper };

