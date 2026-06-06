<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { useAndroidLite } from '../utils/deviceDetect';
  import * as THREE from 'three';
  import { gsap } from 'gsap';

  export let onComplete: () => void = () => {};

  let canvasElement: HTMLCanvasElement;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let renderer: THREE.WebGLRenderer;
  let animationFrameId: number;
  let animationComplete = false;

  let showText = false;
  let showTagline = false;
  let elaraLetters: boolean[] = Array(5).fill(false);

  // ── Android lite: CSS-only splash, no WebGL/Three.js/GSAP ──
  let liteVisible = false;
  let liteTagline = false;
  let liteLetters: boolean[] = Array(5).fill(false);

  const GOLD_LIGHT   = 0xFFD700;
  const BRONZE       = 0xC8860A;
  const AMBER        = 0xD4830A;
  const OBSIDIAN     = 0x0C0804;

  let hexMeshes: THREE.Mesh[] = [];
  let sigil: THREE.Mesh;
  let orbitLight: THREE.PointLight;
  let particles: THREE.Points;
  let bgPlane: THREE.Mesh;

  onMount(() => {
    if (useAndroidLite) {
      runLiteSplash();
      return;
    }

    const fallbackTimeout = setTimeout(() => {
      if (!animationComplete) {
        console.warn('⚠️ Splash animation timeout - proceeding to app');
        animationComplete = true;
        onComplete();
      }
    }, 6000);

    try {
      setupScene();
      animateSequence();
    } catch (error) {
      console.error('❌ Splash animation error:', error);
      clearTimeout(fallbackTimeout);
      animationComplete = true;
      onComplete();
    }

    return () => clearTimeout(fallbackTimeout);
  });

  onDestroy(() => {
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    if (renderer) renderer.dispose();
  });

  function runLiteSplash() {
    liteVisible = true;
    liteLetters.forEach((_, i) => {
      setTimeout(() => {
        liteLetters[i] = true;
        liteLetters = [...liteLetters];
      }, 120 + i * 100);
    });
    setTimeout(() => { liteTagline = true; }, 750);
    setTimeout(() => {
      animationComplete = true;
      onComplete();
    }, 2400);
  }

  function setupScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(OBSIDIAN);

    camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.set(0, 0, 28);

    renderer = new THREE.WebGLRenderer({ canvas: canvasElement, antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    buildBackground();
    buildHexLattice();
    buildSigil();
    buildParticles();
    buildLighting();

    renderLoop();
  }

  function buildBackground() {
    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const fragmentShader = `
      uniform float uTime;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float voronoi(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float minDist = 1.0;
        for (int x = -1; x <= 1; x++) {
          for (int y = -1; y <= 1; y++) {
            vec2 neighbor = vec2(float(x), float(y));
            vec2 point = vec2(hash(i + neighbor), hash(i + neighbor + vec2(13.7, 99.2)));
            point = 0.5 + 0.5 * sin(uTime * 0.18 + 6.2831 * point);
            vec2 diff = neighbor + point - f;
            minDist = min(minDist, dot(diff, diff));
          }
        }
        return sqrt(minDist);
      }

      void main() {
        vec2 uv = vUv * 4.0;
        float v = voronoi(uv);
        float vein = smoothstep(0.08, 0.22, v) - smoothstep(0.22, 0.60, v);
        vec3 obsidian = vec3(0.045, 0.030, 0.015);
        vec3 amber    = vec3(0.55,  0.28,  0.04);
        vec3 col = mix(obsidian, amber, vein * 0.65);
        col += obsidian * smoothstep(0.85, 1.0, v) * 0.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const geo = new THREE.PlaneGeometry(80, 80);
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uTime: { value: 0 } },
      transparent: false
    });
    bgPlane = new THREE.Mesh(geo, mat);
    bgPlane.position.z = -20;
    (bgPlane.material as THREE.ShaderMaterial).opacity = 0;
    (bgPlane.material as any).transparent = true;
    scene.add(bgPlane);
  }

  function buildHexLattice() {
    const hexGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.08, 6);

    const cols = 11;
    const rows = 9;
    const spacingX = 1.56;
    const spacingY = 1.35;
    const offsetX = (cols - 1) * spacingX * 0.5;
    const offsetY = (rows - 1) * spacingY * 0.5;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = col * spacingX - offsetX + (row % 2 === 0 ? 0 : spacingX * 0.5);
        const y = row * spacingY - offsetY;

        const dist = Math.sqrt(x * x + y * y);
        const maxDist = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
        const t = dist / maxDist;

        const goldBase = new THREE.Color(BRONZE).lerp(new THREE.Color(GOLD_LIGHT), 1 - t * 0.6);

        const mat = new THREE.MeshStandardMaterial({
          color: goldBase,
          metalness: 0.95,
          roughness: 0.12,
          emissive: new THREE.Color(AMBER),
          emissiveIntensity: 0,
          transparent: true,
          opacity: 0
        });

        const mesh = new THREE.Mesh(hexGeo, mat);
        mesh.rotation.x = Math.PI / 2;
        mesh.position.set(x, y, -4);
        mesh.scale.set(0, 0, 0);
        mesh.userData.dist = dist;
        mesh.userData.maxDist = maxDist;
        scene.add(mesh);
        hexMeshes.push(mesh);
      }
    }
  }

  function buildSigil() {
    const geo = new THREE.OctahedronGeometry(2.8, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(GOLD_LIGHT),
      metalness: 1.0,
      roughness: 0.04,
      emissive: new THREE.Color(0x7A3D00),
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0
    });
    sigil = new THREE.Mesh(geo, mat);
    sigil.position.set(0, 40, 2);
    sigil.scale.set(1, 1.3, 1);
    scene.add(sigil);
  }

  function buildParticles() {
    const count = 450;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const goldCol = new THREE.Color(GOLD_LIGHT);
    const amberCol = new THREE.Color(AMBER);

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 18 + Math.random() * 10;
      positions[i * 3]     = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 8;

      const mix = Math.random();
      const col = goldCol.clone().lerp(amberCol, mix);
      colors[i * 3]     = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    particles = new THREE.Points(geo, mat);
    scene.add(particles);
  }

  function buildLighting() {
    const ambient = new THREE.AmbientLight(0x2A1500, 1.2);
    scene.add(ambient);

    const fillLight = new THREE.DirectionalLight(0xC87020, 0.6);
    fillLight.position.set(-8, 6, 10);
    scene.add(fillLight);

    orbitLight = new THREE.PointLight(GOLD_LIGHT, 0, 60);
    orbitLight.position.set(0, 0, 18);
    scene.add(orbitLight);

    const rimLight = new THREE.PointLight(0xFF8C00, 0.8, 50);
    rimLight.position.set(0, -14, 8);
    scene.add(rimLight);
  }

  let clock = new THREE.Clock();
  let orbitAngle = 0;
  let orbitActive = false;

  function renderLoop() {
    animationFrameId = requestAnimationFrame(renderLoop);
    const delta = clock.getDelta();

    if (bgPlane) {
      ((bgPlane.material as THREE.ShaderMaterial).uniforms.uTime as any).value += delta;
    }

    if (sigil) {
      sigil.rotation.y += 0.006;
      sigil.rotation.z += 0.002;
    }

    if (orbitActive && orbitLight) {
      orbitAngle += delta * 1.4;
      orbitLight.position.x = Math.cos(orbitAngle) * 7;
      orbitLight.position.y = Math.sin(orbitAngle * 0.6) * 4;
      orbitLight.position.z = 14 + Math.sin(orbitAngle) * 3;
    }

    if (particles) {
      particles.rotation.y += delta * 0.04;
    }

    renderer.render(scene, camera);
  }

  function animateSequence() {
    const tl = gsap.timeline({
      onComplete: () => {
        console.log('🎉 Splash: Animation complete, transitioning to app...');
        animationComplete = true;
        setTimeout(() => onComplete(), 200);
      }
    });

    const bgMat = bgPlane.material as THREE.ShaderMaterial & { opacity: number };
    const sigilMat = sigil.material as THREE.MeshStandardMaterial;
    const particleMat = particles.material as THREE.PointsMaterial;

    // 0.0s — Bloom: single gold point light ignites
    tl.to(orbitLight, { intensity: 8, duration: 0.35, ease: 'power3.in' }, 0.0)
      .to(orbitLight, { intensity: 3, duration: 0.4, ease: 'power2.out' }, 0.35);

    // 0.4s — Background cellular pattern fades in
    tl.to(bgMat, { opacity: 1, duration: 0.7, ease: 'power2.inOut' }, 0.4);

    // 0.9s — Hex lattice iris-open (radial stagger)
    hexMeshes.forEach(mesh => {
      const t = (mesh.userData.dist / mesh.userData.maxDist);
      const delay = 0.9 + t * 0.65;
      tl.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.38, ease: 'back.out(1.5)' }, delay);
      tl.to(mesh.material as THREE.MeshStandardMaterial, { opacity: 0.82, emissiveIntensity: 0.38, duration: 0.32 }, delay);
    });

    // 1.6s — Sigil drops from above with gold flare
    tl.to(sigilMat, { opacity: 1, duration: 0.3, ease: 'power2.in' }, 1.55);
    tl.to(sigil.position, { y: 0, duration: 0.62, ease: 'back.out(1.4)' }, 1.6);
    tl.to(orbitLight, { intensity: 9, duration: 0.18, ease: 'power3.in' }, 1.65);
    tl.to(orbitLight, { intensity: 3.5, duration: 0.45, ease: 'power2.out' }, 1.83);

    // 1.8s — Orbit light activates
    tl.call(() => { orbitActive = true; }, [], 1.8);

    // 2.2s — Particles converge inward
    tl.to(particleMat, { opacity: 0.85, duration: 0.55, ease: 'power2.inOut' }, 2.1);
    const posAttr = (particles.geometry as THREE.BufferGeometry).getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const origX = posAttr.getX(i);
      const origY = posAttr.getY(i);
      const len = Math.sqrt(origX * origX + origY * origY) || 1;
      const targetR = 2.2 + Math.random() * 1.8;
      const tx = (origX / len) * targetR;
      const ty = (origY / len) * targetR;
      const tz = (Math.random() - 0.5) * 2.5;
      const i3 = i * 3;
      const arr = posAttr.array as Float32Array;
      tl.to({ x: arr[i3], y: arr[i3 + 1], z: arr[i3 + 2] }, {
        x: tx, y: ty, z: tz,
        duration: 0.55 + Math.random() * 0.25,
        ease: 'power2.out',
        onUpdate: function () {
          arr[i3]     = this._targets[0].x;
          arr[i3 + 1] = this._targets[0].y;
          arr[i3 + 2] = this._targets[0].z;
          posAttr.needsUpdate = true;
        }
      }, 2.15 + Math.random() * 0.2);
    }

    // 2.6s — "ELARA" letter stagger
    tl.call(() => {
      showText = true;
      elaraLetters.forEach((_, i) => {
        setTimeout(() => {
          elaraLetters[i] = true;
          elaraLetters = [...elaraLetters];
        }, i * 80);
      });
    }, [], 2.6);

    // 2.85s — Tagline
    tl.call(() => { showTagline = true; }, [], 2.85);

    // 3.0s — Hold

    // 3.4s — Iris close + fade out
    tl.to(sigilMat, { opacity: 0, emissiveIntensity: 0, duration: 0.22, ease: 'power2.in' }, 3.4);
    tl.to(bgMat, { opacity: 0, duration: 0.22, ease: 'power2.in' }, 3.4);
    tl.to(particleMat, { opacity: 0, duration: 0.22 }, 3.4);
    tl.to(orbitLight, { intensity: 0, duration: 0.22 }, 3.4);
    hexMeshes.forEach(mesh => {
      const t = (mesh.userData.dist / mesh.userData.maxDist);
      const delay = 3.4 + t * 0.18;
      tl.to(mesh.scale, { x: 0, y: 0, z: 0, duration: 0.2, ease: 'power2.in' }, delay);
    });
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
  <div class="splash lite-splash" class:fade-out={animationComplete}>
    <div class="lite-bg"></div>
    <div class="lite-center" class:visible={liteVisible}>
      <div class="lite-hex-ring"></div>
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
  <canvas bind:this={canvasElement} class="gl-canvas"></canvas>

  {#if showText}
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
    background: #0C0804;
    z-index: 9999;
    transition: opacity 0.28s ease-out;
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
    gap: 0.08em;
    margin-bottom: 20px;
  }

  .elara-char {
    font-family: 'Inter', 'SF Pro Display', sans-serif;
    font-weight: 800;
    font-size: clamp(48px, 13vw, 80px);
    letter-spacing: 0.22em;
    color: transparent;
    background: linear-gradient(
      160deg,
      #5C3200 0%,
      #C8860A 25%,
      #FFD700 48%,
      #FFF5C8 54%,
      #FFD700 60%,
      #C8860A 78%,
      #5C3200 100%
    );
    background-size: 200% auto;
    -webkit-background-clip: text;
    background-clip: text;
    opacity: 0;
    transform: translateY(14px);
    transition: opacity 0.32s ease-out, transform 0.32s cubic-bezier(0.16, 1, 0.3, 1);
    animation: shimmer 3.5s linear infinite;
    text-shadow: none;
    filter: drop-shadow(0 0 18px rgba(255, 200, 40, 0.55))
            drop-shadow(0 0 40px rgba(200, 134, 10, 0.3));
  }

  .elara-char.visible {
    opacity: 1;
    transform: translateY(0);
  }

  @keyframes shimmer {
    0%   { background-position: 200% center; }
    100% { background-position: -200% center; }
  }

  .tagline {
    font-family: 'Inter', sans-serif;
    font-weight: 500;
    font-size: clamp(9px, 2.4vw, 13px);
    letter-spacing: 0.28em;
    color: #D4A95A;
    margin: 0;
    text-transform: uppercase;
    opacity: 0;
    animation: tagFade 0.6s ease-out 0.05s forwards;
  }

  @keyframes tagFade {
    from { opacity: 0; transform: translateY(6px); }
    to   { opacity: 0.88; transform: translateY(0); }
  }

  /* ── Android Lite Splash ── zero GPU, pure CSS ── */
  .lite-splash {
    background: #0C0804;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .lite-bg {
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 70% 60% at 50% 50%, #1A0C02 0%, #0C0804 100%);
  }

  .lite-center {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    opacity: 0;
    transition: opacity 0.3s ease;
  }

  .lite-center.visible {
    opacity: 1;
  }

  .lite-hex-ring {
    width: 72px;
    height: 72px;
    border: 2px solid #C8860A;
    border-radius: 50%;
    margin-bottom: 8px;
    opacity: 0.7;
    clip-path: polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%);
    background: transparent;
    border: none;
    box-shadow: inset 0 0 0 2px #C8860A;
  }

  .lite-word {
    display: flex;
    gap: 0.1em;
  }

  .lite-char {
    font-family: 'Inter', 'SF Pro Display', sans-serif;
    font-weight: 800;
    font-size: clamp(46px, 12vw, 76px);
    letter-spacing: 0.22em;
    color: #C8860A;
    opacity: 0;
    transform: translateY(10px);
    transition: opacity 0.28s ease-out, transform 0.28s ease-out;
  }

  .lite-char.visible {
    opacity: 1;
    transform: translateY(0);
  }

  .lite-tagline {
    font-family: 'Inter', sans-serif;
    font-weight: 500;
    font-size: clamp(8px, 2.2vw, 11px);
    letter-spacing: 0.26em;
    color: #8B5E0A;
    margin: 0;
    text-transform: uppercase;
    opacity: 0;
    animation: tagFade 0.5s ease-out forwards;
  }
</style>
