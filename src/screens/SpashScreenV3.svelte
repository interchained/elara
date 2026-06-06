<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { useAndroidLite } from '../utils/deviceDetect';
  import * as THREE from 'three';
  import { gsap } from 'gsap';

  export let onComplete: () => void = () => {};

  let canvasEl: HTMLCanvasElement;
  let animationFrameId: number;
  let animationComplete = false;

  let statusText = 'AUTHENTICATING';
  let showStatus = false;
  let statusPhase: 'auth' | 'secured' | 'granted' = 'auth';
  let showElara = false;
  let elaraLetters: boolean[] = Array(5).fill(false);
  let showTagline = false;
  let showCursor = true;

  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let renderer: THREE.WebGLRenderer;

  let outerRing: THREE.Mesh;
  let midRing:   THREE.Mesh;
  let innerRing: THREE.Mesh;
  let centerPlate: THREE.Mesh;
  let scanLine: THREE.Mesh;
  let scanGlow: THREE.Mesh;
  let bolts: THREE.Mesh[] = [];
  let boltAngles: number[] = [];
  let tickMarks: THREE.Mesh[] = [];
  let securityLight: THREE.PointLight;
  let goldLight: THREE.PointLight;
  let fillLight: THREE.DirectionalLight;
  let particles: THREE.Points;

  let scanActive = false;
  let scanDir = -1;
  let ringsSpinning = true;
  let cursorBlink: ReturnType<typeof setInterval>;

  const GUNMETAL   = 0x1E2228;
  const STEEL      = 0x3A4050;
  const STEEL_BRIGHT = 0x6A7888;
  const ALERT_RED  = 0xCC1500;
  const ALERT_AMBER= 0xFF4400;
  const GOLD_DARK  = 0xA06008;
  const GOLD       = 0xC8860A;
  const GOLD_LIGHT = 0xFFD700;
  const OBSIDIAN   = 0x050608;

  // ── Android Lite path ──────────────────────────────────────────
  let liteLetters: boolean[] = Array(5).fill(false);
  let liteTagline = false;
  let liteVisible = false;

  onMount(() => {
    if (useAndroidLite) { runLiteSplash(); return; }

    const fallback = setTimeout(() => {
      if (!animationComplete) { animationComplete = true; onComplete(); }
    }, 9000);

    cursorBlink = setInterval(() => { showCursor = !showCursor; }, 530);

    try {
      setupScene();
      runCinematic();
    } catch (e) {
      clearTimeout(fallback);
      animationComplete = true;
      onComplete();
    }
    return () => { clearTimeout(fallback); clearInterval(cursorBlink); };
  });

  onDestroy(() => {
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    if (renderer) renderer.dispose();
    clearInterval(cursorBlink);
  });

  function runLiteSplash() {
    liteVisible = true;
    ['E','L','A','R','A'].forEach((_, i) => {
      setTimeout(() => { liteLetters[i] = true; liteLetters = [...liteLetters]; }, 180 + i * 100);
    });
    setTimeout(() => { liteTagline = true; }, 950);
    setTimeout(() => { animationComplete = true; onComplete(); }, 2600);
  }

  // ── Scene Setup ────────────────────────────────────────────────
  function setupScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(OBSIDIAN);
    scene.fog = new THREE.FogExp2(OBSIDIAN, 0.028);

    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.set(0, 0, 26);

    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    buildVaultDoor();
    buildScanLine();
    buildBolts();
    buildParticles();
    buildLighting();
    renderLoop();
  }

  function buildVaultDoor() {
    // Outer vault frame ring
    const outerGeo = new THREE.TorusGeometry(7.4, 0.55, 16, 90);
    const outerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(GUNMETAL),
      metalness: 0.98, roughness: 0.18,
      emissive: new THREE.Color(ALERT_RED), emissiveIntensity: 0,
      transparent: true, opacity: 0,
    });
    outerRing = new THREE.Mesh(outerGeo, outerMat);
    scene.add(outerRing);

    // Mid ring — combination dial, rotates clockwise
    const midGeo = new THREE.TorusGeometry(5.8, 0.40, 12, 72);
    const midMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(STEEL),
      metalness: 0.92, roughness: 0.25,
      emissive: new THREE.Color(ALERT_RED), emissiveIntensity: 0,
      transparent: true, opacity: 0,
    });
    midRing = new THREE.Mesh(midGeo, midMat);
    scene.add(midRing);

    // Inner ring — counter-rotates
    const innerGeo = new THREE.TorusGeometry(4.2, 0.34, 10, 56);
    const innerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(STEEL),
      metalness: 0.90, roughness: 0.30,
      emissive: new THREE.Color(ALERT_RED), emissiveIntensity: 0,
      transparent: true, opacity: 0,
    });
    innerRing = new THREE.Mesh(innerGeo, innerMat);
    scene.add(innerRing);

    // Center vault face plate
    const plateGeo = new THREE.CircleGeometry(3.78, 72);
    const plateMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x080A0C),
      metalness: 0.75, roughness: 0.45,
      emissive: new THREE.Color(0x000000), emissiveIntensity: 0,
      transparent: true, opacity: 0,
    });
    centerPlate = new THREE.Mesh(plateGeo, plateMat);
    centerPlate.position.z = 0.15;
    scene.add(centerPlate);

    // Raised hub — center circle with cross engraving
    const hubGeo = new THREE.CylinderGeometry(1.1, 1.1, 0.18, 32);
    const hubMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(STEEL_BRIGHT), metalness: 0.98, roughness: 0.12,
      transparent: true, opacity: 0,
    });
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.32;
    scene.add(hub);

    // Tick marks on outer ring (24 marks)
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const major = i % 6 === 0;
      const tickGeo = new THREE.BoxGeometry(0.07, major ? 0.5 : 0.25, 0.07);
      const tickMat = new THREE.MeshStandardMaterial({
        color: major ? new THREE.Color(GOLD) : new THREE.Color(STEEL_BRIGHT),
        metalness: 1.0, roughness: 0.08,
        transparent: true, opacity: 0,
        emissive: major ? new THREE.Color(GOLD_DARK) : new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(Math.cos(angle) * 7.4, Math.sin(angle) * 7.4, 0.35);
      tick.rotation.z = angle;
      tickMarks.push(tick);
      scene.add(tick);
    }

    // Spokes on mid ring
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const spokeGeo = new THREE.BoxGeometry(0.1, 2.0, 0.08);
      const spokeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(GUNMETAL), metalness: 0.95, roughness: 0.2,
        transparent: true, opacity: 0,
      });
      const spoke = new THREE.Mesh(spokeGeo, spokeMat);
      spoke.position.set(Math.cos(angle) * 4.9, Math.sin(angle) * 4.9, 0.05);
      spoke.rotation.z = angle + Math.PI / 2;
      scene.add(spoke);
    }
  }

  function buildScanLine() {
    // Main scanline — thin red beam
    const geo = new THREE.PlaneGeometry(20, 0.04);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xFF1800, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    scanLine = new THREE.Mesh(geo, mat);
    scanLine.position.set(0, 8.5, 1.5);
    scene.add(scanLine);

    // Wider soft glow beneath it
    const glowGeo = new THREE.PlaneGeometry(20, 0.55);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xFF2200, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    scanGlow = new THREE.Mesh(glowGeo, glowMat);
    scanGlow.position.set(0, 8.5, 1.4);
    scene.add(scanGlow);
  }

  function buildBolts() {
    const count = 8;
    const radius = 6.85;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      boltAngles.push(angle);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      const geo = new THREE.CylinderGeometry(0.24, 0.20, 1.8, 10);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(STEEL_BRIGHT),
        metalness: 0.98, roughness: 0.10,
        emissive: new THREE.Color(ALERT_RED), emissiveIntensity: 0,
        transparent: true, opacity: 0,
      });
      const bolt = new THREE.Mesh(geo, mat);
      // Position and orient each bolt radially
      bolt.position.set(x, y, 0.2);
      bolt.rotation.z = angle + Math.PI / 2;
      scene.add(bolt);
      bolts.push(bolt);
    }
  }

  function buildParticles() {
    const count = 280;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const gc = new THREE.Color(GOLD_LIGHT);
    const rc = new THREE.Color(ALERT_RED);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 9;
      pos[i * 3]     = Math.cos(angle) * r;
      pos[i * 3 + 1] = Math.sin(angle) * r;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 5;
      const mix = Math.random();
      const c = rc.clone().lerp(gc, mix);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color',    new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.07, vertexColors: true,
      transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    particles = new THREE.Points(geo, mat);
    scene.add(particles);
  }

  function buildLighting() {
    scene.add(new THREE.AmbientLight(0x080608, 2.5));

    securityLight = new THREE.PointLight(ALERT_RED, 0, 100);
    securityLight.position.set(0, 0, 14);
    scene.add(securityLight);

    goldLight = new THREE.PointLight(GOLD_LIGHT, 0, 100);
    goldLight.position.set(0, 0, 12);
    scene.add(goldLight);

    fillLight = new THREE.DirectionalLight(0x1A0800, 0.5);
    fillLight.position.set(-12, 8, 10);
    scene.add(fillLight);

    const rimRight = new THREE.DirectionalLight(0x0A0A14, 0.3);
    rimRight.position.set(12, -6, 8);
    scene.add(rimRight);
  }

  const clock = new THREE.Clock();
  let midSpin  = 0.28;
  let innerSpin = -0.22;

  function renderLoop() {
    animationFrameId = requestAnimationFrame(renderLoop);
    const dt = clock.getDelta();

    if (ringsSpinning) {
      if (midRing)   midRing.rotation.z   += dt * midSpin;
      if (innerRing) innerRing.rotation.z -= dt * innerSpin;
    }

    if (scanActive) {
      const spd = 13;
      scanLine.position.y  += dt * spd * scanDir;
      scanGlow.position.y   = scanLine.position.y;
      if (scanLine.position.y < -8.5 || scanLine.position.y > 8.5) {
        scanDir *= -1;
      }
    }

    if (particles) particles.rotation.z += dt * 0.018;

    renderer.render(scene, camera);
  }

  // ── Main Cinematic Timeline ────────────────────────────────────
  function runCinematic() {
    const tl = gsap.timeline({
      onComplete: () => { animationComplete = true; setTimeout(() => onComplete(), 180); }
    });

    const oMat  = outerRing.material  as THREE.MeshStandardMaterial;
    const mMat  = midRing.material    as THREE.MeshStandardMaterial;
    const iMat  = innerRing.material  as THREE.MeshStandardMaterial;
    const pMat  = centerPlate.material as THREE.MeshStandardMaterial;
    const sMat  = scanLine.material   as THREE.MeshBasicMaterial;
    const sgMat = scanGlow.material   as THREE.MeshBasicMaterial;
    const ptMat = particles.material  as THREE.PointsMaterial;

    // ── 0.0s — Red security light pulses on ──────────────────────
    tl.to(securityLight, { intensity: 6.5, duration: 0.38, ease: 'power3.in' }, 0.0)
      .to(securityLight, { intensity: 3.0, duration: 0.40, ease: 'power2.out' }, 0.38);

    // ── 0.2s — Outer ring materialises from dark ─────────────────
    tl.to(oMat, { opacity: 1, emissiveIntensity: 0.5, duration: 0.55, ease: 'power2.inOut' }, 0.2);
    tl.to(mMat, { opacity: 0.92, emissiveIntensity: 0.45, duration: 0.5,  ease: 'power2.inOut' }, 0.38);
    tl.to(iMat, { opacity: 0.88, emissiveIntensity: 0.40, duration: 0.45, ease: 'power2.inOut' }, 0.52);
    tl.to(pMat, { opacity: 1, duration: 0.4, ease: 'power2.inOut' }, 0.58);
    tickMarks.forEach((t, i) => {
      const tm = t.material as THREE.MeshStandardMaterial;
      tl.to(tm, { opacity: 0.85, duration: 0.3 }, 0.3 + i * 0.012);
    });
    bolts.forEach((b, i) => {
      const bm = b.material as THREE.MeshStandardMaterial;
      tl.to(bm, { opacity: 0.9, emissiveIntensity: 0.38, duration: 0.3 }, 0.35 + i * 0.05);
    });

    // ── 0.85s — Scan line sweeps (2 passes) ──────────────────────
    tl.to(sMat,  { opacity: 0.9, duration: 0.12 }, 0.85);
    tl.to(sgMat, { opacity: 0.22, duration: 0.12 }, 0.85);
    tl.call(() => { scanActive = true; scanDir = -1; }, [], 0.85);

    // Pulse security light with scan
    tl.to(securityLight, { intensity: 5, duration: 0.12, ease: 'power2.in' }, 0.85);
    tl.to(securityLight, { intensity: 2.8, duration: 0.3, ease: 'power2.out' }, 0.97);

    // ── 0.95s — AUTHENTICATING text ──────────────────────────────
    tl.call(() => { statusPhase = 'auth'; showStatus = true; }, [], 0.95);

    // ── 1.9s — Scan ends, rings begin to slow ────────────────────
    tl.to(sMat,  { opacity: 0, duration: 0.25 }, 1.88);
    tl.to(sgMat, { opacity: 0, duration: 0.25 }, 1.88);
    tl.call(() => { scanActive = false; ringsSpinning = false; }, [], 1.9);

    // ── 2.0s — Status changes to SECURED ─────────────────────────
    tl.call(() => { statusPhase = 'secured'; }, [], 2.02);

    // ── 2.15s — Red → Gold color transition across all rings ─────
    const lerpObj = { p: 0 };
    tl.to(lerpObj, {
      p: 1, duration: 0.7, ease: 'power2.inOut',
      onUpdate() {
        const p = lerpObj.p;
        const red  = new THREE.Color(ALERT_RED);
        const gold = new THREE.Color(GOLD);
        const darkG = new THREE.Color(GUNMETAL);
        const midG  = new THREE.Color(0x2A2010);
        [oMat, mMat, iMat].forEach(mat => {
          mat.emissive.lerpColors(red, gold, p);
          mat.color.lerpColors(darkG, midG, p);
        });
        bolts.forEach(b => {
          const bm = b.material as THREE.MeshStandardMaterial;
          bm.emissive.lerpColors(red, gold, p);
        });
        tickMarks.forEach(t => {
          const tm = t.material as THREE.MeshStandardMaterial;
          tm.emissiveIntensity = p * 0.6;
        });
        securityLight.color.lerpColors(new THREE.Color(ALERT_RED), new THREE.Color(GOLD_LIGHT), p);
        securityLight.intensity = 3.0 * (1 - p);
        goldLight.intensity = p * 5.5;
      }
    }, 2.15);

    // ── 2.5s — Bolts retract one by one (mechanical snap) ────────
    bolts.forEach((bolt, i) => {
      const angle = boltAngles[i];
      const retractDist = 2.4;
      const tx = Math.cos(angle) * (6.85 + retractDist);
      const ty = Math.sin(angle) * (6.85 + retractDist);
      tl.to(bolt.position, {
        x: tx, y: ty, duration: 0.22, ease: 'power3.in',
      }, 2.52 + i * 0.07);
      tl.to(bolt.material as THREE.MeshStandardMaterial, {
        emissiveIntensity: 1.0, opacity: 0.6, duration: 0.15,
      }, 2.52 + i * 0.07);
      tl.to(bolt.material as THREE.MeshStandardMaterial, {
        opacity: 0, duration: 0.2,
      }, 2.68 + i * 0.07);
      // Gold spark pulse per bolt retraction
      tl.to(goldLight, { intensity: goldLight.intensity + 1.2, duration: 0.08, ease: 'power3.in' }, 2.52 + i * 0.07);
      tl.to(goldLight, { intensity: 5.5, duration: 0.14, ease: 'power2.out' }, 2.60 + i * 0.07);
    });

    // ── 2.6s — ACCESS GRANTED status ─────────────────────────────
    tl.call(() => { statusPhase = 'granted'; }, [], 2.62);

    // ── 2.7s — Particles emerge (gold dust) ──────────────────────
    tl.to(ptMat, { opacity: 0.65, duration: 0.5, ease: 'power2.inOut' }, 2.7);

    // ── 3.0s — Vault door irises closed / contracts away ─────────
    tl.to(outerRing.scale, { x: 0.001, y: 0.001, duration: 0.42, ease: 'power3.in' }, 3.0);
    tl.to(midRing.scale,   { x: 0.001, y: 0.001, duration: 0.38, ease: 'power3.in' }, 3.06);
    tl.to(innerRing.scale, { x: 0.001, y: 0.001, duration: 0.34, ease: 'power3.in' }, 3.12);
    tl.to(oMat, { opacity: 0, duration: 0.35 }, 3.05);
    tl.to(mMat, { opacity: 0, duration: 0.30 }, 3.10);
    tl.to(iMat, { opacity: 0, duration: 0.26 }, 3.15);
    tl.to(pMat, { opacity: 0, duration: 0.32, ease: 'power2.in' }, 3.05);
    tickMarks.forEach((t, i) => {
      const tm = t.material as THREE.MeshStandardMaterial;
      tl.to(tm, { opacity: 0, duration: 0.2 }, 3.0 + i * 0.008);
    });

    // ── 3.1s — Gold light floods the void ────────────────────────
    tl.to(goldLight, { intensity: 12, duration: 0.22, ease: 'power3.in' }, 3.1);
    tl.to(goldLight, { intensity: 2.5, duration: 0.55, ease: 'power2.out' }, 3.32);

    // ── 3.25s — ELARA emerges ─────────────────────────────────────
    tl.call(() => {
      showStatus = false;
      showElara  = true;
      ['E','L','A','R','A'].forEach((_, i) => {
        setTimeout(() => { elaraLetters[i] = true; elaraLetters = [...elaraLetters]; }, i * 82);
      });
    }, [], 3.28);

    // ── 3.7s — Tagline ───────────────────────────────────────────
    tl.call(() => { showTagline = true; }, [], 3.72);

    // ── 4.5s — Fade out ──────────────────────────────────────────
    tl.to(ptMat,    { opacity: 0, duration: 0.35 }, 4.45);
    tl.to(goldLight, { intensity: 0, duration: 0.35 }, 4.45);
  }

  function handleResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
</script>

<svelte:window on:resize={handleResize} />

{#if useAndroidLite}
  <div class="splash lite" class:fade-out={animationComplete}>
    <div class="lite-center" class:visible={liteVisible}>
      <div class="lite-word">
        {#each ['E','L','A','R','A'] as char, i}
          <span class="lite-char" class:visible={liteLetters[i]}>{char}</span>
        {/each}
      </div>
      {#if liteTagline}
        <p class="lite-tagline">YOUR KEYS. YOUR GOLD. YOUR SOVEREIGNTY.</p>
      {/if}
    </div>
  </div>
{:else}
<div class="splash" class:fade-out={animationComplete}>
  <canvas bind:this={canvasEl} class="gl-canvas"></canvas>

  <!-- Security status terminal -->
  {#if showStatus}
    <div class="status-terminal">
      <span class="status-label">
        {#if statusPhase === 'auth'}
          <span class="status-dot dot-red"></span> VAULT AUTHENTICATION IN PROGRESS
        {:else if statusPhase === 'secured'}
          <span class="status-dot dot-amber"></span> SECURITY PROTOCOLS VERIFIED
        {:else if statusPhase === 'granted'}
          <span class="status-dot dot-gold"></span> ACCESS GRANTED — VAULT UNLOCKED
        {/if}
      </span>
      {#if statusPhase === 'auth'}
        <span class="status-cursor" class:visible={showCursor}>█</span>
      {/if}
    </div>
  {/if}

  <!-- Corner security HUD marks -->
  <div class="hud-corner hud-tl"></div>
  <div class="hud-corner hud-tr"></div>
  <div class="hud-corner hud-bl"></div>
  <div class="hud-corner hud-br"></div>

  <!-- ELARA wordmark -->
  {#if showElara}
    <div class="text-layer">
      <div class="elara-word">
        {#each ['E','L','A','R','A'] as char, i}
          <span class="elara-char" class:visible={elaraLetters[i]}>{char}</span>
        {/each}
      </div>
      {#if showTagline}
        <p class="tagline">YOUR KEYS. YOUR GOLD. YOUR SOVEREIGNTY.</p>
      {/if}
    </div>
  {/if}
</div>
{/if}

<style>
  .splash {
    position: fixed;
    inset: 0;
    background: #050608;
    z-index: 9999;
    transition: opacity 0.32s ease-out;
    overflow: hidden;
  }

  .splash.fade-out {
    opacity: 0;
    pointer-events: none;
  }

  .gl-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  /* ── Security Status Terminal ──────────────────────────────── */
  .status-terminal {
    position: absolute;
    bottom: 22%;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: 'Courier New', 'SF Mono', monospace;
    font-size: clamp(9px, 2vw, 12px);
    font-weight: 600;
    letter-spacing: 0.18em;
    color: #CC2200;
    text-transform: uppercase;
    white-space: nowrap;
    animation: termFade 0.18s ease-out forwards;
  }

  .status-terminal.secured { color: #FF8800; }

  @keyframes termFade {
    from { opacity: 0; transform: translateX(-50%) translateY(4px); }
    to   { opacity: 1; transform: translateX(-50%) translateY(0); }
  }

  .status-label {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .status-dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .dot-red  { background: #CC1500; box-shadow: 0 0 6px #CC1500; animation: pulse-red 0.9s ease-in-out infinite; }
  .dot-amber{ background: #FF6600; box-shadow: 0 0 6px #FF6600; animation: pulse-amber 0.8s ease-in-out infinite; }
  .dot-gold { background: #C8860A; box-shadow: 0 0 8px #FFD700; animation: pulse-gold 1.1s ease-in-out infinite; }

  @keyframes pulse-red   { 0%,100%{opacity:1;} 50%{opacity:0.35;} }
  @keyframes pulse-amber { 0%,100%{opacity:1;} 50%{opacity:0.40;} }
  @keyframes pulse-gold  { 0%,100%{opacity:1;} 50%{opacity:0.60;} }

  .status-cursor {
    opacity: 0;
    color: #CC1500;
    font-size: 0.9em;
    transition: opacity 0.1s;
  }
  .status-cursor.visible { opacity: 1; }

  /* ── HUD corner brackets ──────────────────────────────────── */
  .hud-corner {
    position: absolute;
    width: 22px;
    height: 22px;
    opacity: 0.45;
    animation: hudFade 0.6s ease-out 0.4s both;
  }

  @keyframes hudFade {
    from { opacity: 0; }
    to   { opacity: 0.45; }
  }

  .hud-tl { top: 18px; left: 18px;
    border-top: 1.5px solid #C8860A; border-left: 1.5px solid #C8860A; }
  .hud-tr { top: 18px; right: 18px;
    border-top: 1.5px solid #C8860A; border-right: 1.5px solid #C8860A; }
  .hud-bl { bottom: 18px; left: 18px;
    border-bottom: 1.5px solid #C8860A; border-left: 1.5px solid #C8860A; }
  .hud-br { bottom: 18px; right: 18px;
    border-bottom: 1.5px solid #C8860A; border-right: 1.5px solid #C8860A; }

  /* ── ELARA Text Layer ─────────────────────────────────────── */
  .text-layer {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    z-index: 10;
  }

  .elara-word {
    display: flex;
    gap: 0.06em;
    margin-bottom: 18px;
  }

  .elara-char {
    font-family: 'Inter', 'SF Pro Display', sans-serif;
    font-weight: 800;
    font-size: clamp(50px, 13.5vw, 84px);
    letter-spacing: 0.24em;
    color: transparent;
    background: linear-gradient(
      155deg,
      #3D1A00 0%,
      #C8860A 22%,
      #FFD700 46%,
      #FFF8D0 52%,
      #FFD700 58%,
      #C8860A 80%,
      #3D1A00 100%
    );
    background-size: 220% auto;
    -webkit-background-clip: text;
    background-clip: text;
    opacity: 0;
    transform: translateY(16px) scale(0.96);
    transition: opacity 0.35s ease-out, transform 0.38s cubic-bezier(0.16, 1, 0.3, 1);
    animation: shimmer 3s linear infinite;
    filter: drop-shadow(0 0 20px rgba(255, 200, 40, 0.6))
            drop-shadow(0 0 48px rgba(200, 134, 10, 0.32));
  }

  .elara-char.visible {
    opacity: 1;
    transform: translateY(0) scale(1);
  }

  @keyframes shimmer {
    0%   { background-position: 220% center; }
    100% { background-position: -220% center; }
  }

  .tagline {
    font-family: 'Inter', sans-serif;
    font-weight: 500;
    font-size: clamp(8px, 2.2vw, 12px);
    letter-spacing: 0.3em;
    color: #B8883A;
    margin: 0;
    text-transform: uppercase;
    opacity: 0;
    animation: tagFade 0.55s ease-out 0.05s forwards;
  }

  @keyframes tagFade {
    from { opacity: 0; transform: translateY(5px); }
    to   { opacity: 0.85; transform: translateY(0); }
  }

  /* ── Android Lite ─────────────────────────────────────────── */
  .lite {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #050608;
  }

  .lite-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 18px;
    opacity: 0;
    transition: opacity 0.3s ease;
  }

  .lite-center.visible { opacity: 1; }

  .lite-word { display: flex; gap: 0.1em; }

  .lite-char {
    font-family: 'Inter', 'SF Pro Display', sans-serif;
    font-weight: 800;
    font-size: clamp(44px, 12vw, 74px);
    letter-spacing: 0.22em;
    color: #C8860A;
    opacity: 0;
    transform: translateY(10px);
    transition: opacity 0.28s ease-out, transform 0.28s ease-out;
  }

  .lite-char.visible { opacity: 1; transform: translateY(0); }

  .lite-tagline {
    font-family: 'Inter', sans-serif;
    font-weight: 500;
    font-size: clamp(8px, 2.1vw, 11px);
    letter-spacing: 0.26em;
    color: #7A5008;
    margin: 0;
    text-transform: uppercase;
    opacity: 0;
    animation: tagFade 0.5s ease-out forwards;
  }
</style>
