// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// ============================================================================
//  TINY-SECP256K1 (Pure ESM Version)
//  - Compatible with bitcoinjs-lib / BIP32Factory / ECPairFactory
//  - Safe for Vite + Capacitor WebView (no require, no CJS)
//  - Returns plain Array() so Buffer.from() always works
// ============================================================================

import { ec as EC } from "elliptic";
import BN from "bn.js";

const secp = new EC("secp256k1");

// Secp256k1 curve order (n) as a 32-byte array
const CURVE_ORDER = secp.curve.n.toArrayLike(Array, "be", 32);

// Helper: Byte compare
function compareBytes(a, b) {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return a.length - b.length;
}

// Validate EC point
function isPoint(p) {
  if (!p || typeof p.length === "undefined") return false;
  if (p.length < 33) return false;

  const type = p[0];
  const x = p.slice(1, 33);
  if (Array.from(x).every((b) => b === 0)) return false;

  const curvePrime = secp.curve.p.toArrayLike(Uint8Array, "be", 32);
  if (compareBytes(x, curvePrime) >= 0) return false;

  if ((type === 0x02 || type === 0x03) && p.length === 33) {
    try {
      secp.keyFromPublic(Array.from(p));
      return true;
    } catch {
      return false;
    }
  }

  if (type === 0x04 && p.length === 65) {
    const y = p.slice(33);
    if (Array.from(y).every((b) => b === 0)) return false;
    if (compareBytes(y, curvePrime) >= 0) return false;
    try {
      secp.keyFromPublic(Array.from(p));
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

// Validate private key: 1..n-1
function isPrivate(d) {
  if (!d || d.length !== 32) return false;
  if (Array.from(d).every((b) => b === 0)) return false;
  return compareBytes(d, CURVE_ORDER) < 0;
}

// Scalar (tweak)
function isScalar(d, { allowZero = true } = {}) {
  if (!d || d.length !== 32) return false;
  const isZero = Array.from(d).every((b) => b === 0);
  if (!allowZero && isZero) return false;
  return compareBytes(d, CURVE_ORDER) < 0;
}

function pointFromScalar(d, compressed = true) {
  if (!isPrivate(d)) return null;
  try {
    const key = secp.keyFromPrivate(Array.from(d));
    return key.getPublic().encode("array", compressed);
  } catch {
    return null;
  }
}

function pointCompress(p, compressed = true) {
  if (!isPoint(p)) return null;
  try {
    return secp
      .keyFromPublic(Array.from(p))
      .getPublic()
      .encode("array", compressed);
  } catch {
    return null;
  }
}

function pointAddScalar(p, tweak, compressed = true) {
  if (!isPoint(p) || !isPrivate(tweak)) return null;
  try {
    const A = secp.keyFromPublic(Array.from(p)).getPublic();
    const T = secp.keyFromPrivate(Array.from(tweak)).getPublic();
    const R = A.add(T);
    if (R.isInfinity()) return null;
    return R.encode("array", compressed);
  } catch {
    return null;
  }
}

function pointMultiply(p, tweak, compressed = true) {
  if (!isPoint(p) || !isPrivate(tweak)) return null;
  try {
    const A = secp.keyFromPublic(Array.from(p)).getPublic();
    const scalar = new BN(Array.from(tweak));
    const R = A.mul(scalar);
    if (R.isInfinity()) return null;
    return R.encode("array", compressed);
  } catch {
    return null;
  }
}

function pointAdd(pA, pB, compressed = true) {
  if (!isPoint(pA) || !isPoint(pB)) return null;
  try {
    const A = secp.keyFromPublic(Array.from(pA)).getPublic();
    const B = secp.keyFromPublic(Array.from(pB)).getPublic();
    const R = A.add(B);
    if (R.isInfinity()) return null;
    return R.encode("array", compressed);
  } catch {
    return null;
  }
}

function privateAdd(d, tweak) {
  if (!isPrivate(d) || !isScalar(tweak, { allowZero: true })) return null;
  try {
    const n = secp.curve.n;
    const D = new BN(Array.from(d));
    const T = new BN(Array.from(tweak));
    const R = D.add(T).umod(n);
    if (R.isZero()) return null;
    return R.toArrayLike(Array, "be", 32);
  } catch {
    return null;
  }
}

function privateSub(d, tweak) {
  if (!isPrivate(d) || !isScalar(tweak, { allowZero: true })) return null;
  try {
    const n = secp.curve.n;
    const D = new BN(Array.from(d));
    const T = new BN(Array.from(tweak));
    const R = D.sub(T).umod(n);
    if (R.isZero()) return null;
    return R.toArrayLike(Array, "be", 32);
  } catch {
    return null;
  }
}

function privateNegate(d) {
  if (!isPrivate(d)) return null;
  try {
    const n = secp.curve.n;
    const D = new BN(Array.from(d));
    const R = n.sub(D);
    return R.toArrayLike(Array, "be", 32);
  } catch {
    return null;
  }
}

function sign(h, d) {
  if (!h || h.length !== 32 || !isPrivate(d)) return null;
  try {
    const key = secp.keyFromPrivate(Array.from(d));
    const sig = key.sign(Array.from(h), { canonical: true });
    const r = sig.r.toArrayLike(Array, "be", 32);
    const s = sig.s.toArrayLike(Array, "be", 32);
    return r.concat(s);
  } catch {
    return null;
  }
}

function verify(h, Q, signature) {
  if (!h || h.length !== 32) return false;
  if (!isPoint(Q)) return false;
  if (!signature || signature.length !== 64) return false;
  try {
    const key = secp.keyFromPublic(Array.from(Q));
    const r = new BN(Array.from(signature.slice(0, 32)));
    const s = new BN(Array.from(signature.slice(32, 64)));
    return key.verify(Array.from(h), { r, s });
  } catch {
    return false;
  }
}

// TAPROOT
function xOnlyPointAddTweak(p, tweak) {
  if (!p || p.length !== 32) return null;
  if (!isScalar(tweak, { allowZero: true })) return null;
  try {
    const full = [0x02].concat(Array.from(p));
    const P = secp.keyFromPublic(full).getPublic();
    const tBN = new BN(Array.from(tweak));
    const T = secp.g.mul(tBN);
    const R = P.add(T);
    if (R.isInfinity()) return null;

    return {
      parity: R.getY().isOdd() ? 1 : 0,
      xOnlyPubkey: R.getX().toArrayLike(Array, "be", 32),
    };
  } catch {
    return null;
  }
}

// Export ESM only
const eccLib = {
  isPoint,
  isPrivate,
  pointFromScalar,
  pointCompress,
  pointAdd,
  pointAddScalar,
  pointMultiply,
  privateAdd,
  privateSub,
  privateNegate,
  sign,
  verify,
  xOnlyPointAddTweak,
  CURVE_ORDER,
};

export default eccLib;
export {
  isPoint,
  isPrivate,
  pointFromScalar,
  pointCompress,
  pointAdd,
  pointAddScalar,
  pointMultiply,
  privateAdd,
  privateSub,
  privateNegate,
  sign,
  verify,
  xOnlyPointAddTweak,
  CURVE_ORDER,
};
