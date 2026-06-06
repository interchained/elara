<div align="center">

# ⬡ ELARA WALLET

### _Your keys. Your coins. Your sovereignty — carved in gold._

**A premium, open-source mobile wallet for Bitcoin (BTC) and Interchained (ITC).**
Real cryptography. Zero custody. A gold honeycomb interface that treats your money like it matters.

`Capacitor` · `Svelte` · `Vite` · `bitcoinjs-lib` · `GPL-3.0`

</div>

---

> Most wallets ask you to trust them.
> **Elara asks you to trust math.**
>
> Every key is generated on your device, encrypted on your device, and signed on your device.
> No server holds your seed. No company holds your coins. No one can freeze, seize, or read what is yours.
> This is what self-custody was supposed to feel like — and now the source is open, so you never have to take our word for it.

📖 **Read the full story → [LORE.md](./LORE.md)** — why Elara exists, and why you should build on it.

> [!WARNING]
> **Non-custodial software.** You alone are responsible for your keys, seed phrases, and funds.
> Read the code. Test with small amounts first. There is no "forgot password."

## Features

- **Multi-coin**: Bitcoin (BTC) and Interchained (ITC)
- **Real crypto**: BIP39 seed phrases, BIP32 HD derivation, on-device signing with `bitcoinjs-lib` / `interchainedjs-lib`
- **Wallet types**: Lightning Mode (WIF-only, single address) and full HD wallets
- **Multi-path BTC import**: BIP84, BIP49, BIP44, P2PKH scanning
- **Security**: 6-digit PIN, biometric unlock, encrypted local storage, seed phrase backup
- **Send / Receive**: QR scanning & generation, live fee estimation, VWAP pricing
- **Watch-only wallets** and multi-wallet management
- **Live prices** via HTTPS polling with offline caching
- **Local push notifications** for price alerts and incoming/confirmed transactions
- **Android Aceternity skin**: GPU-friendly animated borders, spotlight & depth effects, foldable-safe layout

## Tech Stack

- **Framework**: [Capacitor](https://capacitorjs.com/) (native Android/iOS)
- **UI**: Svelte 4 + TypeScript
- **Build**: Vite 5
- **Crypto**: `bitcoinjs-lib`, `bip32`, `bip39`, `ecpair`, `tiny-secp256k1`, `interchainedjs-lib`

## Getting Started

### 1. Prerequisites

- Node.js 18+ and npm
- For Android builds: Android Studio + JDK 17
- For iOS builds: Xcode (macOS only)

### 2. Install

```bash
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

Then edit `.env` and add your own API keys (Malachi AI, ChangeNOW, RevenueCat). Each is optional — features that depend on a missing key are simply disabled.

### 4. Run in the browser (development)

```bash
npm run dev
```

Open the printed local URL. This is the fastest way to develop the UI.

To produce an optimized web build:

```bash
npm run build
```

## Building for Mobile

The web app is built with Vite, then synced into the native shell with Capacitor.

```bash
# Build the web assets
npm run cap:vite

# Sync into the Android project
npm run cap:sync

# Open Android Studio to run/build
npm run android:open
```

### Android release signing

Release builds require your own signing keystore. Generate one:

```bash
keytool -genkeypair -v -keystore my-release-key.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias my-key-alias
```

Then provide the signing details via environment variables (see `.env.example`) before running a release build. **Never commit your keystore or passwords.**

## Project Structure

```
elara_shipping/
├── src/
│   ├── components/   # Reusable UI components
│   ├── screens/      # Page-level screens (Dashboard, Send, Receive, ...)
│   ├── services/     # Crypto, balance, price, notification logic
│   ├── stores/       # Svelte writable stores (state management)
│   ├── styles/       # Design system, themes, android-skin.css
│   └── utils/        # Helpers (device detection, formatting, ...)
├── public/           # Static assets + service worker
├── android/          # Capacitor Android project (no signing keys included)
├── capacitor-electrum-tcp/  # Local Capacitor plugin for ElectrumX TCP
├── patches/          # patch-package patches
├── capacitor.config.ts
├── vite.config.mts
└── .env.example
```

## Security & Disclosure

- No private keys, seed phrases, or API secrets are stored in this repository.
- Provide all credentials via your local `.env` file (git-ignored).
- This software is provided as-is. See [LICENSE](./LICENSE).

## License

Elara Wallet is licensed under the GNU General Public License version 3 or later.

SPDX-License-Identifier: GPL-3.0-or-later

Commercial licenses are available from Interchained LLC for closed-source, proprietary, white-label, embedded, or non-GPL use.
See:

LICENSE
LICENSE-NOTICE.md
COMMERCIAL-LICENSE.md
Commercial Use

Elara Wallet is open source for open builders.

If you use, modify, or distribute Elara Wallet under the GPL, your use must comply with the GPL.

If you want to use Elara Wallet or any part of its codebase in a closed-source, proprietary, white-label, embedded, or non-GPL product, you must obtain a separate commercial license from Interchained LLC.

Disclaimer

Elara Wallet is provided without warranty.

Cryptocurrency wallet software involves risk. Always review, test, and secure your own use of this software before relying on it for real funds.

Maintainer

Interchained LLC
dev@interchained.org
interchained.org

See the [LICENSE](./LICENSE) file for details.
