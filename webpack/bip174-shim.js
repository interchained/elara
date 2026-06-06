// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// BIP174 Shim - Re-exports Psbt + adds missing checkForInput/checkForOutput helpers
// Required by interchainedjs-lib which expects legacy bip174 exports

const bip174 = require('bip174');

// Re-export everything from bip174
module.exports = bip174;

// Add missing helper functions that interchainedjs-lib expects
function checkForInput(inputs, inputIndex) {
  if (!inputs || !Array.isArray(inputs)) {
    throw new Error('Invalid inputs array');
  }
  if (inputIndex < 0 || inputIndex >= inputs.length) {
    throw new Error(`Input index ${inputIndex} out of range`);
  }
  return inputs[inputIndex];
}

function checkForOutput(outputs, outputIndex) {
  if (!outputs || !Array.isArray(outputs)) {
    throw new Error('Invalid outputs array');
  }
  if (outputIndex < 0 || outputIndex >= outputs.length) {
    throw new Error(`Output index ${outputIndex} out of range`);
  }
  return outputs[outputIndex];
}

module.exports.checkForInput = checkForInput;
module.exports.checkForOutput = checkForOutput;
