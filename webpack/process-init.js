// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
// 🔧 CRITICAL: Initialize global.process BEFORE any other code runs
// This file is injected as the FIRST webpack entry point
// to prevent "Cannot read properties of undefined (reading 'version')" crashes

if (typeof global.process === 'undefined') {
  const platform = (global.isAndroid && 'android') || (global.isIOS && 'ios') || 'mobile';
  global.process = {
    // Core properties that crypto libraries check
    browser: false,
    version: 'v18.0.0',
    versions: { node: '18.0.0', v8: '10.0.0' },
    platform: platform,
    arch: 'arm64',
    
    // Environment
    env: { NODE_ENV: 'production' },
    
    // Process info
    pid: 1,
    title: 'nativescript',
    argv: [],
    
    // Methods (no-ops for mobile)
    cwd: function() { return '/'; },
    chdir: function() {},
    umask: function() { return 0; },
    
    // Event emitter stubs
    on: function() {},
    once: function() {},
    off: function() {},
    emit: function() {},
    removeListener: function() {},
    
    // Timing
    nextTick: function(fn) { setTimeout(fn, 0); },
    exit: function() {},
    
    // Streams (undefined but won't crash on checks)
    stdout: undefined,
    stderr: undefined,
    stdin: undefined,
  };
}

// Also define as window.process for browser-style checks
if (typeof window !== 'undefined' && typeof window.process === 'undefined') {
  window.process = global.process;
}

console.log('✅ Process polyfill initialized:', global.process.version);

