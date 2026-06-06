// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// -----------------------------------------------------------
// bip174 STUB (Safe fallback for NativeScript + Mobile builds)
// -----------------------------------------------------------
// bitcoinjs-lib imports several deep paths inside bip174.
// This stub fulfills ALL of them, preventing bundler errors,
// but ensures unsupported PSBT v1 functionality never runs.

const empty = Buffer.alloc(0);

function unsupported() {
  throw new Error("bip174 PSBT features are unavailable in this environment.");
}

// ---- converters ----
const varint = {
  decode: () => 0,
  encode: () => empty,
};

const varbuff = {
  decode: () => empty,
  encode: () => empty,
};

const tools = {
  readVarint: () => 0,
  writeVarint: () => empty,
  readVarbuff: () => empty,
  writeVarbuff: () => empty,
};

// ---- utils ----
const utils = {
  checkKeyBuffer: () => true,
  isValidKey: () => true,
  isValidBufferKey: () => true,
  unsupported,
};

// ---- keyValue (never used by bitcoinjs-lib internal PSBT engine)
const keyValue = {
  decode: unsupported,
  encode: unsupported,
};

// -----------------------------------------------------------
// EXPORT MATCHES bip174 STRUCTURE
// bitcoinjs-lib deep-imports these exact modules.
// -----------------------------------------------------------

module.exports = {
  varint,
  varbuff,
  tools,
  utils,
  keyValue,
  unsupported,
};
