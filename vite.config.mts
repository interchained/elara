import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import wasm from "vite-plugin-wasm";
import topLevelAwait from "vite-plugin-top-level-await";
import { nodePolyfills } from "vite-plugin-node-polyfills";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig({
  plugins: [
    svelte(),
    wasm(),
    topLevelAwait(),
    nodePolyfills({
      include: ['buffer', 'process', 'util', 'stream', 'events', 'crypto'],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
    })
  ],
  server: {
    allowedHosts: [
      ".localhost",
      "bc346815-c0e9-40e7-a7e0-e1b4296b058c-00-u0p2gwpckocd.worf.replit.dev",
    ],
    host: "0.0.0.0",
    port: 5000,
    hmr: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      }
    }
  },
  build: {
    target: 'esnext',
    minify: 'terser',
    rollupOptions: {
      external: ['@elara/capacitor-electrum-tcp'],
      output: {
        manualChunks: {
          // Vendor chunks for better caching
          'crypto-bitcoin': ['bitcoinjs-lib', 'bip39', 'bip32', 'ecpair'],
          'crypto-interchained': ['interchainedjs-lib'],
        },
      },
    },
    terserOptions: {
      compress: {
        drop_console: true, // Strip console.log/warn/error from production
        drop_debugger: true,
      },
    },
    chunkSizeWarningLimit: 600, // Increase limit since crypto libs are large
  },
  esbuild: {
    drop: ['console', 'debugger'], // Strip console and debugger statements from production
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      "@components": resolve(__dirname, "./src/components"),
      "@screens": resolve(__dirname, "./src/screens"),
      "@services": resolve(__dirname, "./src/services"),
      "@styles": resolve(__dirname, "./src/styles"),
      "@utils": resolve(__dirname, "./src/utils"),

      // 🔥 FORCE BITCOINJS TO USE YOUR CUSTOM ECC
      "tiny-secp256k1": resolve(__dirname, "webpack/tiny-secp256k1-js.js"),
      "tiny-secp256k1/lib": resolve(__dirname, "webpack/tiny-secp256k1-js.js"),
      "tiny-secp256k1/lib/index": resolve(__dirname, "webpack/tiny-secp256k1-js.js"),
    },
  },
});
