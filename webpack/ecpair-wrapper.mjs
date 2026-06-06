// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
/**
 * ECPair Wrapper for NativeScript Compatibility (ESM)
 * Handles Array ↔ Buffer conversion for bitcoinjs-lib in NativeScript
 */

import { ECPairFactory as ECPairFactory_REAL } from 'ecpair';

export function ECPairFactory(ecc) {
  const ECPair = ECPairFactory_REAL(ecc);
  
  function ensureBuffer(data) {
    if (!data) return data;
    if (Buffer.isBuffer(data)) return data;
    if (Array.isArray(data)) return Buffer.from(data);
    if (data.length !== undefined) return Buffer.from(data);
    return data;
  }
  
  function wrapKeyPair(keyPair) {
    return new Proxy(keyPair, {
      get(target, prop) {
        const value = target[prop];
        
        // Wrap Buffer properties
        if (prop === 'publicKey' || prop === 'privateKey') {
          return ensureBuffer(value);
        }
        
        // Wrap methods that use Buffers
        if (prop === 'sign' && typeof value === 'function') {
          return function(hash, lowR) {
            return ensureBuffer(value.call(target, ensureBuffer(hash), lowR));
          };
        }
        
        if (prop === 'verify' && typeof value === 'function') {
          return function(hash, signature) {
            return value.call(target, ensureBuffer(hash), ensureBuffer(signature));
          };
        }
        
        // Wrap toWIF to ensure it works properly
        if (prop === 'toWIF' && typeof value === 'function') {
          return function() {
            return value.call(target);
          };
        }
        
        return value;
      }
    });
  }
  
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

export default ECPairFactory;
