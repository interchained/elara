// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// Complete & safe process polyfill for NativeScript
const process = {
  // Basic environment
  browser: false,
  env: { NODE_ENV: "production" },

  // Node compatibility values
  version: "v20.0.0",
  versions: {
    node: "20.0.0",
    v8: "10.0.0",
  },

  // Platform info
  platform: global.isAndroid ? "android" : "ios",
  arch: "arm64",

  // Process info
  pid: 1,
  title: "nativescript",
  argv: [],

  // Methods
  cwd() {
    return "/";
  },
  chdir() {},
  umask() {
    return 0;
  },

  // Event stubs
  on() {},
  once() {},
  off() {},
  emit() {},

  // Tick/Exit stubs
  exit() {},
  nextTick(fn) {
    setTimeout(fn, 0);
  },

  // Optional streams (undefined is OK)
  stdout: undefined,
  stderr: undefined,
  stdin: undefined,
};

// Make sure global.process is set
global.process = global.process || process;

module.exports = process;

