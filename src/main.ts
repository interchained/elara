// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans
import App from './App.svelte';
import './styles/global.css';
import { registerServiceWorker } from './registerSW';
import { isAndroid } from './utils/deviceDetect';
import './styles/android-skin.css';

registerServiceWorker();

if (isAndroid) {
  document.documentElement.classList.add('android-lite');
}
document.documentElement.classList.add('android-skin');

const app = new App({
  target: document.getElementById('app')!
});

const preLoader = document.getElementById('pre-loader');
if (preLoader) {
  preLoader.style.transition = 'opacity 0.4s ease';
  preLoader.style.opacity = '0';
  preLoader.style.pointerEvents = 'none';
  setTimeout(() => preLoader.remove(), 450);
}

export default app;
