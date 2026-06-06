<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<div class="honeycomb-bg">
  <span class="spark spark-1"></span>
  <span class="spark spark-2"></span>
  <span class="spark spark-3"></span>
</div>

<style>
  .honeycomb-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    background-image: url('/assets/bg-honeycomb.png');
    background-size: cover;
    background-position: center top;
    background-repeat: no-repeat;
    pointer-events: none;
    z-index: 0;
  }

  .spark {
    position: absolute;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    pointer-events: none;
  }

  .spark-1 {
    top: 18%;
    left: 8%;
    background: radial-gradient(circle, rgba(232,160,32,0.95) 0%, rgba(245,197,64,0.4) 50%, transparent 100%);
    box-shadow: 0 0 10px rgba(232,160,32,0.7), 0 0 24px rgba(232,160,32,0.3);
    animation: spark-pulse 7s ease-in-out infinite alternate;
  }

  .spark-2 {
    top: 52%;
    right: 10%;
    width: 5px;
    height: 5px;
    background: radial-gradient(circle, rgba(245,197,64,0.9) 0%, rgba(0,212,255,0.3) 60%, transparent 100%);
    box-shadow: 0 0 8px rgba(245,197,64,0.6), 0 0 18px rgba(0,212,255,0.2);
    animation: spark-pulse 10s 2s ease-in-out infinite alternate;
  }

  .spark-3 {
    bottom: 22%;
    left: 5%;
    width: 6px;
    height: 6px;
    background: radial-gradient(circle, rgba(232,160,32,0.85) 0%, rgba(180,79,255,0.25) 60%, transparent 100%);
    box-shadow: 0 0 9px rgba(232,160,32,0.6), 0 0 20px rgba(180,79,255,0.15);
    animation: spark-pulse 8s 4s ease-in-out infinite alternate;
  }

  @keyframes spark-pulse {
    0%   { opacity: 0.2; transform: scale(0.8); }
    100% { opacity: 1.0; transform: scale(1.3); }
  }

  :global(.android-skin) .honeycomb-bg {
    background-image: none !important;
  }

  :global(.android-skin) .honeycomb-bg::before {
    content: '';
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse at 20% 0%, rgba(120, 80, 200, 0.06) 0%, transparent 50%),
      radial-gradient(ellipse at 80% 100%, rgba(212, 168, 67, 0.04) 0%, transparent 50%),
      radial-gradient(ellipse at 50% 50%, rgba(30, 30, 50, 0.3) 0%, transparent 70%);
    pointer-events: none;
    z-index: 0;
  }

  :global(.android-skin) .spark {
    display: none !important;
  }
</style>
