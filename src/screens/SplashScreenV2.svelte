<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { useAndroidLite, isAndroid } from '../utils/deviceDetect';
  import { haptics } from '../utils/haptics';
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
  let showLogo = false;
  let logoBloom = false;
  let showLightRays = false;

  let vignetteOpacity = 0;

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
  let bloomPlane: THREE.Mesh;
  let engravedRings: THREE.Mesh[] = [];
  let dialDots: THREE.Mesh[] = [];

  let scanActive = false;
  let scanDir = -1;
  let ringsSpinning = true;
  let cursorBlink: ReturnType<typeof setInterval>;
  let gsapTimeline: gsap.core.Timeline | null = null;
  let splashTimeouts: ReturnType<typeof setTimeout>[] = [];

  let particleState: 'idle' | 'spiral' | 'burst' = 'idle';
  let particleOrigPositions: Float32Array;

  const GUNMETAL   = 0x1E2228;
  const STEEL      = 0x3A4050;
  const STEEL_BRIGHT = 0x6A7888;
  const ALERT_RED  = 0xCC1500;
  const ALERT_AMBER= 0xFF4400;
  const GOLD_DARK  = 0xA06008;
  const GOLD       = 0xC8860A;
  const GOLD_LIGHT = 0xFFD700;
  const OBSIDIAN   = 0x050608;

  let liteLetters: boolean[] = Array(5).fill(false);
  let liteTagline = false;
  let liteVisible = false;

  const useAndroidPremium: boolean = isAndroid && !useAndroidLite;

  let acePhase: 'idle' | 'sweep' | 'ring' | 'logo' | 'text' | 'done' = 'idle';
  let aceStatusPhase: 'auth' | 'secured' | 'granted' = 'auth';
  let aceShowStatus = false;
  let aceShowLogo = false;
  let aceLogoBloom = false;
  let aceShowElara = false;
  let aceElaraLetters: boolean[] = Array(5).fill(false);
  let aceShowTagline = false;
  let aceRingActive = false;
  let aceSweepActive = false;
  let aceTimeouts: ReturnType<typeof setTimeout>[] = [];

  function runAndroidPremiumSplash() {
    acePhase = 'sweep';
    aceSweepActive = true;

    aceTimeouts.push(setTimeout(() => {
      aceShowStatus = true;
      aceStatusPhase = 'auth';
    }, 400));

    aceTimeouts.push(setTimeout(() => {
      aceRingActive = true;
      acePhase = 'ring';
    }, 600));

    aceTimeouts.push(setTimeout(() => {
      aceStatusPhase = 'secured';
      haptics.medium();
    }, 1400));

    aceTimeouts.push(setTimeout(() => {
      aceStatusPhase = 'granted';
      haptics.heavy();
    }, 2000));

    aceTimeouts.push(setTimeout(() => {
      aceShowStatus = false;
      acePhase = 'logo';
      aceShowLogo = true;
      aceTimeouts.push(setTimeout(() => { aceLogoBloom = true; }, 80));
    }, 2300));

    aceTimeouts.push(setTimeout(() => {
      acePhase = 'text';
      aceShowElara = true;
      haptics.light();
      ['E','L','A','R','A'].forEach((_, i) => {
        aceTimeouts.push(setTimeout(() => {
          aceElaraLetters[i] = true;
          aceElaraLetters = [...aceElaraLetters];
        }, i * 100));
      });
    }, 2900));

    aceTimeouts.push(setTimeout(() => {
      aceShowTagline = true;
    }, 3500));

    aceTimeouts.push(setTimeout(() => {
      acePhase = 'done';
      animationComplete = true;
      aceTimeouts.push(setTimeout(() => onComplete(), 180));
    }, 4200));
  }

  onMount(() => {
    if (useAndroidLite) { runLiteSplash(); return; }
    if (useAndroidPremium) { runAndroidPremiumSplash(); return; }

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
    if (gsapTimeline) gsapTimeline.kill();
    splashTimeouts.forEach(t => clearTimeout(t));
    aceTimeouts.forEach(t => clearTimeout(t));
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

  function setupScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(OBSIDIAN);
    scene.fog = new THREE.FogExp2(OBSIDIAN, 0.028);

    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.set(0, 0, 28);

    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    buildVaultDoor();
    buildEngravedRings();
    buildDialDots();
    buildScanLine();
    buildBolts();
    buildParticles();
    buildBloomPlane();
    buildLighting();
    renderLoop();
  }

  function buildVaultDoor() {
    const outerGeo = new THREE.TorusGeometry(7.4, 0.55, 16, 90);
    const outerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(GUNMETAL),
      metalness: 0.98, roughness: 0.18,
      emissive: new THREE.Color(ALERT_RED), emissiveIntensity: 0,
      transparent: true, opacity: 0,
    });
    outerRing = new THREE.Mesh(outerGeo, outerMat);
    scene.add(outerRing);

    const midGeo = new THREE.TorusGeometry(5.8, 0.40, 12, 72);
    const midMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(STEEL),
      metalness: 0.92, roughness: 0.25,
      emissive: new THREE.Color(ALERT_RED), emissiveIntensity: 0,
      transparent: true, opacity: 0,
    });
    midRing = new THREE.Mesh(midGeo, midMat);
    scene.add(midRing);

    const innerGeo = new THREE.TorusGeometry(4.2, 0.34, 10, 56);
    const innerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(STEEL),
      metalness: 0.90, roughness: 0.30,
      emissive: new THREE.Color(ALERT_RED), emissiveIntensity: 0,
      transparent: true, opacity: 0,
    });
    innerRing = new THREE.Mesh(innerGeo, innerMat);
    scene.add(innerRing);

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

    const hubGeo = new THREE.CylinderGeometry(1.1, 1.1, 0.18, 32);
    const hubMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(STEEL_BRIGHT), metalness: 0.98, roughness: 0.12,
      transparent: true, opacity: 0,
    });
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.32;
    scene.add(hub);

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

  function buildEngravedRings() {
    const radii = [1.5, 2.2, 3.0];
    radii.forEach(r => {
      const geo = new THREE.TorusGeometry(r, 0.03, 8, 48);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(STEEL_BRIGHT),
        metalness: 0.95, roughness: 0.15,
        transparent: true, opacity: 0,
        emissive: new THREE.Color(GOLD_DARK), emissiveIntensity: 0,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.z = 0.2;
      engravedRings.push(ring);
      scene.add(ring);
    });
  }

  function buildDialDots() {
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const geo = new THREE.SphereGeometry(0.08, 8, 8);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(GOLD),
        metalness: 1.0, roughness: 0.1,
        transparent: true, opacity: 0,
        emissive: new THREE.Color(GOLD_DARK), emissiveIntensity: 0,
      });
      const dot = new THREE.Mesh(geo, mat);
      dot.position.set(Math.cos(angle) * 5.8, Math.sin(angle) * 5.8, 0.45);
      dialDots.push(dot);
      scene.add(dot);
    }
  }

  function buildScanLine() {
    const geo = new THREE.PlaneGeometry(20, 0.04);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xFF1800, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    scanLine = new THREE.Mesh(geo, mat);
    scanLine.position.set(0, 8.5, 1.5);
    scene.add(scanLine);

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
      bolt.position.set(x, y, 0.2);
      bolt.rotation.z = angle + Math.PI / 2;
      scene.add(bolt);
      bolts.push(bolt);
    }
  }

  function buildParticles() {
    const count = 450;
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

    particleOrigPositions = new Float32Array(pos);

    const mat = new THREE.PointsMaterial({
      size: 0.07, vertexColors: true,
      transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    particles = new THREE.Points(geo, mat);
    scene.add(particles);
  }

  function buildBloomPlane() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255, 215, 0, 0.8)');
    grad.addColorStop(0.3, 'rgba(200, 134, 10, 0.4)');
    grad.addColorStop(0.7, 'rgba(160, 96, 8, 0.1)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const texture = new THREE.CanvasTexture(canvas);
    const geo = new THREE.PlaneGeometry(18, 18);
    const mat = new THREE.MeshBasicMaterial({
      map: texture, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    bloomPlane = new THREE.Mesh(geo, mat);
    bloomPlane.position.z = 0.5;
    scene.add(bloomPlane);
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
  let innerSpin = 0.22;
  let elapsedTime = 0;

  function renderLoop() {
    animationFrameId = requestAnimationFrame(renderLoop);
    const dt = clock.getDelta();
    elapsedTime += dt;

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

    if (particles) {
      particles.rotation.z += dt * 0.018;

      if (particleState === 'spiral') {
        const posAttr = particles.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const shrink = Math.max(0.3, 1 - dt * 0.8);
        const spin = dt * 2.5;
        for (let i = 0; i < arr.length / 3; i++) {
          arr[i * 3]     *= shrink;
          arr[i * 3 + 1] *= shrink;
          const angle = Math.atan2(arr[i * 3 + 1], arr[i * 3]) + spin;
          const curDist = Math.sqrt(arr[i * 3] ** 2 + arr[i * 3 + 1] ** 2);
          arr[i * 3]     = Math.cos(angle) * curDist;
          arr[i * 3 + 1] = Math.sin(angle) * curDist;
        }
        posAttr.needsUpdate = true;
      }

      const ptMat = particles.material as THREE.PointsMaterial;
      ptMat.size = 0.07 + Math.sin(elapsedTime * 3) * 0.015;
    }

    if (engravedRings.length > 0) {
      engravedRings.forEach((ring, i) => {
        ring.rotation.z += dt * (i % 2 === 0 ? 0.05 : -0.04);
      });
    }

    renderer.render(scene, camera);
  }

  function runCinematic() {
    const tl = gsap.timeline({
      onComplete: () => { animationComplete = true; const t = setTimeout(() => onComplete(), 180); splashTimeouts.push(t); }
    });
    gsapTimeline = tl;

    const oMat  = outerRing.material  as THREE.MeshStandardMaterial;
    const mMat  = midRing.material    as THREE.MeshStandardMaterial;
    const iMat  = innerRing.material  as THREE.MeshStandardMaterial;
    const pMat  = centerPlate.material as THREE.MeshStandardMaterial;
    const sMat  = scanLine.material   as THREE.MeshBasicMaterial;
    const sgMat = scanGlow.material   as THREE.MeshBasicMaterial;
    const ptMat = particles.material  as THREE.PointsMaterial;
    const bpMat = bloomPlane.material as THREE.MeshBasicMaterial;

    tl.to(camera.position, { z: 22, duration: 2.0, ease: 'power1.inOut' }, 0.0);

    tl.to({}, { duration: 0.5, onUpdate: function() { vignetteOpacity = this.progress() * 0.55; } }, 0.0);

    tl.to(securityLight, { intensity: 6.5, duration: 0.38, ease: 'power3.in' }, 0.0)
      .to(securityLight, { intensity: 3.0, duration: 0.40, ease: 'power2.out' }, 0.38);

    tl.to(oMat, { opacity: 1, emissiveIntensity: 0.5, duration: 0.55, ease: 'power2.inOut' }, 0.2);
    tl.to(mMat, { opacity: 0.92, emissiveIntensity: 0.45, duration: 0.5,  ease: 'power2.inOut' }, 0.38);
    tl.to(iMat, { opacity: 0.88, emissiveIntensity: 0.40, duration: 0.45, ease: 'power2.inOut' }, 0.52);
    tl.to(pMat, { opacity: 1, duration: 0.4, ease: 'power2.inOut' }, 0.58);

    engravedRings.forEach((ring, i) => {
      const rm = ring.material as THREE.MeshStandardMaterial;
      tl.to(rm, { opacity: 0.3, emissiveIntensity: 0.15, duration: 0.4 }, 0.5 + i * 0.08);
    });

    dialDots.forEach((dot, i) => {
      const dm = dot.material as THREE.MeshStandardMaterial;
      tl.to(dm, { opacity: 0.7, emissiveIntensity: 0.3, duration: 0.25 }, 0.42 + i * 0.03);
    });

    tickMarks.forEach((t, i) => {
      const tm = t.material as THREE.MeshStandardMaterial;
      tl.to(tm, { opacity: 0.85, duration: 0.3 }, 0.3 + i * 0.012);
    });
    bolts.forEach((b, i) => {
      const bm = b.material as THREE.MeshStandardMaterial;
      tl.to(bm, { opacity: 0.9, emissiveIntensity: 0.38, duration: 0.3 }, 0.35 + i * 0.05);
    });

    tl.to(sMat,  { opacity: 0.9, duration: 0.12 }, 0.85);
    tl.to(sgMat, { opacity: 0.22, duration: 0.12 }, 0.85);
    tl.call(() => { scanActive = true; scanDir = -1; particleState = 'spiral'; }, [], 0.85);

    tl.to(securityLight, { intensity: 5, duration: 0.12, ease: 'power2.in' }, 0.85);
    tl.to(securityLight, { intensity: 2.8, duration: 0.3, ease: 'power2.out' }, 0.97);

    tl.call(() => { statusPhase = 'auth'; showStatus = true; }, [], 0.95);

    tl.to(sMat,  { opacity: 0, duration: 0.25 }, 1.88);
    tl.to(sgMat, { opacity: 0, duration: 0.25 }, 1.88);
    tl.call(() => { scanActive = false; ringsSpinning = false; }, [], 1.9);

    tl.call(() => { statusPhase = 'secured'; }, [], 2.02);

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
        engravedRings.forEach(ring => {
          const rm = ring.material as THREE.MeshStandardMaterial;
          rm.emissive.lerpColors(red, gold, p);
          rm.emissiveIntensity = p * 0.4;
        });
        dialDots.forEach(dot => {
          const dm = dot.material as THREE.MeshStandardMaterial;
          dm.emissiveIntensity = p * 0.6;
        });
        securityLight.color.lerpColors(new THREE.Color(ALERT_RED), new THREE.Color(GOLD_LIGHT), p);
        securityLight.intensity = 3.0 * (1 - p);
        goldLight.intensity = p * 5.5;

        vignetteOpacity = 0.55 - p * 0.35;
      }
    }, 2.15);

    tl.to(camera.position, { z: 18, duration: 1.2, ease: 'power2.inOut' }, 2.3);

    bolts.forEach((bolt, i) => {
      const angle = boltAngles[i];
      const retractDist = 2.4;
      const tx = Math.cos(angle) * (6.85 + retractDist);
      const ty = Math.sin(angle) * (6.85 + retractDist);
      const startTime = 2.52 + i * 0.09;
      tl.to(bolt.position, {
        x: tx, y: ty, duration: 0.28, ease: 'power3.in',
      }, startTime);
      tl.to(bolt.material as THREE.MeshStandardMaterial, {
        emissiveIntensity: 1.0, opacity: 0.6, duration: 0.18,
      }, startTime);
      tl.to(bolt.material as THREE.MeshStandardMaterial, {
        opacity: 0, duration: 0.22,
      }, startTime + 0.2);
      tl.to(goldLight, { intensity: goldLight.intensity + 1.2, duration: 0.08, ease: 'power3.in' }, startTime);
      tl.to(goldLight, { intensity: 5.5, duration: 0.14, ease: 'power2.out' }, startTime + 0.08);

      if (i === 0) {
        tl.call(() => { haptics.medium(); }, [], startTime);
      }
    });

    tl.call(() => {
      particleState = 'burst';
      const posAttr = particles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length / 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const r = 6 + Math.random() * 10;
        arr[i * 3]     = Math.cos(angle) * r;
        arr[i * 3 + 1] = Math.sin(angle) * r;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 8;
      }
      posAttr.needsUpdate = true;
      particleState = 'idle';
    }, [], 2.7);

    tl.call(() => {
      statusPhase = 'granted';
      haptics.heavy();
    }, [], 2.77);

    tl.to(ptMat, { opacity: 0.75, duration: 0.5, ease: 'power2.inOut' }, 2.7);

    tl.to(bpMat, { opacity: 0.6, duration: 0.25, ease: 'power3.in' }, 3.05);
    tl.to(bpMat, { opacity: 0.3, duration: 0.45, ease: 'power2.out' }, 3.3);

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
    engravedRings.forEach((ring, i) => {
      const rm = ring.material as THREE.MeshStandardMaterial;
      tl.to(rm, { opacity: 0, duration: 0.25 }, 3.0 + i * 0.04);
    });
    dialDots.forEach((dot, i) => {
      const dm = dot.material as THREE.MeshStandardMaterial;
      tl.to(dm, { opacity: 0, duration: 0.2 }, 3.0 + i * 0.02);
    });

    tl.to(goldLight, { intensity: 14, duration: 0.22, ease: 'power3.in' }, 3.1);
    tl.to(goldLight, { intensity: 2.5, duration: 0.55, ease: 'power2.out' }, 3.32);

    tl.call(() => {
      showStatus = false;
      showLightRays = true;
    }, [], 3.2);

    tl.call(() => {
      showLogo = true;
      splashTimeouts.push(setTimeout(() => { logoBloom = true; }, 50));

      splashTimeouts.push(setTimeout(() => {
        showElara = true;
        haptics.light();
        ['E','L','A','R','A'].forEach((_, i) => {
          splashTimeouts.push(setTimeout(() => { elaraLetters[i] = true; elaraLetters = [...elaraLetters]; }, i * 100));
        });
      }, 650));
    }, [], 3.35);

    tl.call(() => { showTagline = true; }, [], 4.25);

    tl.to(ptMat,    { opacity: 0, duration: 0.35 }, 4.85);
    tl.to(goldLight, { intensity: 0, duration: 0.35 }, 4.85);
    tl.to(bpMat, { opacity: 0, duration: 0.35 }, 4.85);
    tl.to({}, { duration: 0.3, onUpdate: function() { 
      if (this.progress() > 0.5) showLightRays = false;
    }}, 4.85);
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
{:else if useAndroidPremium}
  <div class="splash ace-splash" class:fade-out={animationComplete}>
    <div class="ace-bg">
      <div class="ace-gradient-mesh"></div>
      <div class="ace-sweep" class:active={aceSweepActive}></div>
    </div>

    <div class="ace-ring-container" class:active={aceRingActive}>
      <div class="ace-ring ace-ring-outer"></div>
      <div class="ace-ring ace-ring-mid"></div>
      <div class="ace-ring ace-ring-inner"></div>
      <div class="ace-ring-glow"></div>
    </div>

    {#if aceShowStatus}
      <div class="ace-status">
        <span class="ace-status-label">
          {#if aceStatusPhase === 'auth'}
            <span class="status-dot dot-red"></span> VAULT AUTHENTICATION
          {:else if aceStatusPhase === 'secured'}
            <span class="status-dot dot-amber"></span> PROTOCOLS VERIFIED
          {:else if aceStatusPhase === 'granted'}
            <span class="status-dot dot-gold"></span> ACCESS GRANTED
          {/if}
        </span>
      </div>
    {/if}

    {#if aceShowLogo || aceShowElara}
      <div class="text-layer">
        {#if aceShowLogo}
          <div class="ace-logo-container" class:bloom={aceLogoBloom}>
            <svg class="crescent-keyhole" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="aceGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#A06008" />
                  <stop offset="35%" stop-color="#C8860A" />
                  <stop offset="55%" stop-color="#FFD700" />
                  <stop offset="75%" stop-color="#C8860A" />
                  <stop offset="100%" stop-color="#A06008" />
                </linearGradient>
                <linearGradient id="aceBlueGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#1a3a5c" />
                  <stop offset="50%" stop-color="#2a5a8c" />
                  <stop offset="100%" stop-color="#1a3a5c" />
                </linearGradient>
              </defs>
              <circle class="crescent-outer" cx="52" cy="60" r="42" style="stroke: url(#aceBlueGrad);" />
              <circle class="crescent-gold" cx="52" cy="60" r="38" style="stroke: url(#aceGoldGrad);" />
              <circle class="crescent-cutout" cx="68" cy="56" r="34" />
              <circle class="keyhole-circle" cx="68" cy="50" r="12" style="fill: url(#aceGoldGrad);" />
              <circle class="keyhole-circle-inner" cx="68" cy="50" r="7" />
              <polygon class="keyhole-shaft" points="60,56 76,56 72,82 64,82" style="fill: url(#aceGoldGrad);" />
            </svg>
          </div>
        {/if}

        {#if aceShowElara}
          <div class="elara-word">
            {#each ['E','L','A','R','A'] as char, i}
              <span class="ace-elara-char" class:visible={aceElaraLetters[i]}>{char}</span>
            {/each}
          </div>
        {/if}
        {#if aceShowTagline}
          <p class="tagline">YOUR KEYS. YOUR GOLD. YOUR SOVEREIGNTY.</p>
        {/if}
      </div>
    {/if}
  </div>
{:else}
<div class="splash" class:fade-out={animationComplete}>
  <canvas bind:this={canvasEl} class="gl-canvas"></canvas>

  <div class="vignette-overlay" style="opacity: {vignetteOpacity}"></div>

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

  <div class="hud-corner hud-tl"></div>
  <div class="hud-corner hud-tr"></div>
  <div class="hud-corner hud-bl"></div>
  <div class="hud-corner hud-br"></div>

  {#if showLightRays}
    <div class="light-rays"></div>
  {/if}

  {#if showLogo || showElara}
    <div class="text-layer">
      {#if showLogo}
        <div class="logo-container" class:bloom={logoBloom}>
          <svg class="crescent-keyhole" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#A06008" />
                <stop offset="35%" stop-color="#C8860A" />
                <stop offset="55%" stop-color="#FFD700" />
                <stop offset="75%" stop-color="#C8860A" />
                <stop offset="100%" stop-color="#A06008" />
              </linearGradient>
              <linearGradient id="blueGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#1a3a5c" />
                <stop offset="50%" stop-color="#2a5a8c" />
                <stop offset="100%" stop-color="#1a3a5c" />
              </linearGradient>
              <filter id="glowFilter">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
              <filter id="outerGlow">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <circle class="crescent-outer" cx="52" cy="60" r="42" />
            <circle class="crescent-blue" cx="52" cy="60" r="40" />
            <circle class="crescent-gold" cx="52" cy="60" r="38" />
            <circle class="crescent-cutout" cx="68" cy="56" r="34" />

            <circle class="keyhole-circle" cx="68" cy="50" r="12" />
            <circle class="keyhole-circle-inner" cx="68" cy="50" r="7" />
            <polygon class="keyhole-shaft" points="60,56 76,56 72,82 64,82" />

            <circle class="keyhole-glow" cx="68" cy="50" r="7" />
          </svg>
        </div>
      {/if}

      {#if showElara}
        <div class="elara-word">
          {#each ['E','L','A','R','A'] as char, i}
            <span class="elara-char" class:visible={elaraLetters[i]}>{char}</span>
          {/each}
        </div>
      {/if}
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

  .vignette-overlay {
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0.95) 100%);
    pointer-events: none;
    z-index: 2;
  }

  .light-rays {
    position: absolute;
    inset: 0;
    z-index: 3;
    pointer-events: none;
    opacity: 0;
    animation: raysIn 0.6s ease-out 0.1s forwards;
    background: conic-gradient(
      from 0deg at 50% 50%,
      transparent 0deg,
      rgba(255, 215, 0, 0.06) 8deg,
      transparent 16deg,
      transparent 30deg,
      rgba(200, 134, 10, 0.05) 38deg,
      transparent 46deg,
      transparent 60deg,
      rgba(255, 215, 0, 0.07) 68deg,
      transparent 76deg,
      transparent 90deg,
      rgba(200, 134, 10, 0.04) 98deg,
      transparent 106deg,
      transparent 120deg,
      rgba(255, 215, 0, 0.06) 128deg,
      transparent 136deg,
      transparent 150deg,
      rgba(200, 134, 10, 0.05) 158deg,
      transparent 166deg,
      transparent 180deg,
      rgba(255, 215, 0, 0.06) 188deg,
      transparent 196deg,
      transparent 210deg,
      rgba(200, 134, 10, 0.05) 218deg,
      transparent 226deg,
      transparent 240deg,
      rgba(255, 215, 0, 0.07) 248deg,
      transparent 256deg,
      transparent 270deg,
      rgba(200, 134, 10, 0.04) 278deg,
      transparent 286deg,
      transparent 300deg,
      rgba(255, 215, 0, 0.06) 308deg,
      transparent 316deg,
      transparent 330deg,
      rgba(200, 134, 10, 0.05) 338deg,
      transparent 346deg,
      transparent 360deg
    );
    animation: raysIn 0.6s ease-out 0.1s forwards, raysSpin 12s linear infinite;
  }

  @keyframes raysIn {
    from { opacity: 0; }
    to   { opacity: 1; }
  }

  @keyframes raysSpin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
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
    z-index: 10;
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
    z-index: 10;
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

  /* ── CSS Crescent Keyhole Logo ──────────────────────────────── */
  .logo-container {
    width: 88px;
    height: 88px;
    margin-bottom: 20px;
    opacity: 0;
    transform: scale(0.4);
    transition: opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1), transform 0.7s cubic-bezier(0.16, 1, 0.3, 1);
    filter: drop-shadow(0 0 0px rgba(255, 215, 0, 0));
  }

  .logo-container.bloom {
    opacity: 1;
    transform: scale(1);
    filter: drop-shadow(0 0 15px rgba(255, 215, 0, 0.5))
            drop-shadow(0 0 35px rgba(200, 134, 10, 0.3));
    animation: logoBreathe 3s ease-in-out 0.8s infinite;
  }

  @keyframes logoBreathe {
    0%, 100% {
      filter: drop-shadow(0 0 15px rgba(255, 215, 0, 0.5))
              drop-shadow(0 0 35px rgba(200, 134, 10, 0.3));
    }
    50% {
      filter: drop-shadow(0 0 22px rgba(255, 215, 0, 0.7))
              drop-shadow(0 0 50px rgba(200, 134, 10, 0.45));
    }
  }

  .crescent-keyhole {
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .crescent-outer {
    fill: none;
    stroke: url(#blueGrad);
    stroke-width: 3.5;
    stroke-dasharray: 264;
    stroke-dashoffset: 264;
    animation: drawArc 0.8s cubic-bezier(0.4, 0, 0.2, 1) 0.1s forwards;
  }

  .crescent-blue {
    fill: none;
    stroke: url(#blueGrad);
    stroke-width: 2;
    opacity: 0.6;
    stroke-dasharray: 252;
    stroke-dashoffset: 252;
    animation: drawArc 0.7s cubic-bezier(0.4, 0, 0.2, 1) 0.2s forwards, shimmerEdge 3s linear 1s infinite;
  }

  .crescent-gold {
    fill: none;
    stroke: url(#goldGrad);
    stroke-width: 4;
    stroke-dasharray: 239;
    stroke-dashoffset: 239;
    animation: drawArc 0.7s cubic-bezier(0.4, 0, 0.2, 1) 0.15s forwards;
    filter: url(#glowFilter);
  }

  .crescent-cutout {
    fill: #050608;
  }

  .keyhole-circle {
    fill: url(#goldGrad);
    opacity: 0;
    transform-origin: 68px 50px;
    animation: keyholeCircleIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) 0.6s forwards;
    filter: url(#glowFilter);
  }

  .keyhole-circle-inner {
    fill: #0a0c10;
    opacity: 0;
    animation: fadeIn 0.3s ease-out 0.75s forwards;
  }

  .keyhole-shaft {
    fill: url(#goldGrad);
    opacity: 0;
    transform-origin: 68px 69px;
    animation: shaftDrop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) 0.8s forwards;
    filter: url(#glowFilter);
  }

  .keyhole-glow {
    fill: transparent;
    opacity: 0;
    animation: keyholeGlowPulse 2.5s ease-in-out 1.1s infinite;
  }

  @keyframes drawArc {
    to { stroke-dashoffset: 0; }
  }

  @keyframes shimmerEdge {
    0%   { stroke-dashoffset: 0; }
    50%  { stroke-dashoffset: 50; }
    100% { stroke-dashoffset: 0; }
  }

  @keyframes keyholeCircleIn {
    from { opacity: 0; transform: scale(0); }
    to   { opacity: 1; transform: scale(1); }
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to   { opacity: 1; }
  }

  @keyframes shaftDrop {
    from { opacity: 0; transform: scaleY(0) translateY(-10px); }
    to   { opacity: 1; transform: scaleY(1) translateY(0); }
  }

  @keyframes keyholeGlowPulse {
    0%, 100% {
      fill: rgba(255, 215, 0, 0.0);
      filter: drop-shadow(0 0 4px rgba(255, 215, 0, 0.3));
    }
    50% {
      fill: rgba(255, 215, 0, 0.15);
      filter: drop-shadow(0 0 12px rgba(255, 215, 0, 0.6));
    }
  }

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
    transform: translateY(16px) scale(0.3);
    transition: opacity 0.35s ease-out, transform 0.42s cubic-bezier(0.34, 1.56, 0.64, 1);
    animation: shimmer 3s linear infinite;
    filter: drop-shadow(0 0 0px rgba(255, 200, 40, 0));
  }

  .elara-char.visible {
    opacity: 1;
    transform: translateY(0) scale(1);
    filter: drop-shadow(0 0 20px rgba(255, 200, 40, 0.6))
            drop-shadow(0 0 48px rgba(200, 134, 10, 0.32));
    animation: shimmer 3s linear infinite, charFlash 0.4s ease-out;
  }

  @keyframes shimmer {
    0%   { background-position: 220% center; }
    100% { background-position: -220% center; }
  }

  @keyframes charFlash {
    0%   { filter: drop-shadow(0 0 40px rgba(255, 215, 0, 1)) drop-shadow(0 0 80px rgba(255, 200, 40, 0.8)); }
    100% { filter: drop-shadow(0 0 20px rgba(255, 200, 40, 0.6)) drop-shadow(0 0 48px rgba(200, 134, 10, 0.32)); }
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

  /* ── Android Premium Aceternity Splash ─────────────────────── */
  .ace-splash {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ace-bg {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }

  .ace-gradient-mesh {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse at 20% 15%, rgba(120, 80, 200, 0.08) 0%, transparent 50%),
      radial-gradient(ellipse at 80% 85%, rgba(212, 168, 67, 0.06) 0%, transparent 50%),
      radial-gradient(ellipse at 50% 50%, rgba(20, 20, 35, 0.5) 0%, transparent 70%),
      #050608;
  }

  .ace-sweep {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      135deg,
      transparent 0%,
      transparent 40%,
      rgba(212, 168, 67, 0.08) 45%,
      rgba(255, 215, 0, 0.12) 50%,
      rgba(212, 168, 67, 0.08) 55%,
      transparent 60%,
      transparent 100%
    );
    background-size: 300% 300%;
    background-position: 100% 100%;
    opacity: 0;
    transition: opacity 0.3s ease;
  }

  .ace-sweep.active {
    opacity: 1;
    animation: aceSweepMove 2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
  }

  @keyframes aceSweepMove {
    0%   { background-position: 100% 100%; }
    100% { background-position: 0% 0%; }
  }

  .ace-ring-container {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 200px;
    height: 200px;
    opacity: 0;
    transition: opacity 0.5s ease;
    z-index: 2;
  }

  .ace-ring-container.active {
    opacity: 1;
  }

  .ace-ring {
    position: absolute;
    border-radius: 50%;
    border: 1px solid transparent;
  }

  .ace-ring-outer {
    inset: 0;
    border: 1.5px solid rgba(255, 215, 0, 0.15);
    animation: aceRingSpin 8s linear infinite, aceRingFadeIn 0.6s ease-out forwards;
  }

  .ace-ring-mid {
    inset: 20px;
    border: 1px solid rgba(212, 168, 67, 0.2);
    animation: aceRingSpinReverse 6s linear infinite, aceRingFadeIn 0.6s ease-out 0.15s forwards;
    opacity: 0;
  }

  .ace-ring-inner {
    inset: 42px;
    border: 1px solid rgba(255, 215, 0, 0.25);
    animation: aceRingSpin 4s linear infinite, aceRingFadeIn 0.6s ease-out 0.3s forwards;
    opacity: 0;
  }

  .ace-ring-glow {
    position: absolute;
    inset: 30px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(212, 168, 67, 0.06) 0%, transparent 70%);
    animation: aceGlowPulse 2s ease-in-out infinite;
  }

  @keyframes aceRingSpin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }

  @keyframes aceRingSpinReverse {
    from { transform: rotate(360deg); }
    to   { transform: rotate(0deg); }
  }

  @keyframes aceRingFadeIn {
    from { opacity: 0; transform: rotate(0deg) scale(0.7); }
    to   { opacity: 1; transform: rotate(0deg) scale(1); }
  }

  @keyframes aceGlowPulse {
    0%, 100% { opacity: 0.5; transform: scale(1); }
    50%      { opacity: 1; transform: scale(1.1); }
  }

  .ace-status {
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
    z-index: 10;
  }

  .ace-status-label {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ace-logo-container {
    width: 88px;
    height: 88px;
    margin-bottom: 20px;
    opacity: 0;
    transform: scale(0.4);
    transition: opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1),
                transform 0.7s cubic-bezier(0.16, 1, 0.3, 1),
                filter 0.6s ease;
  }

  .ace-logo-container.bloom {
    opacity: 1;
    transform: scale(1);
    filter: drop-shadow(0 0 15px rgba(255, 215, 0, 0.5))
            drop-shadow(0 0 35px rgba(200, 134, 10, 0.3));
    animation: logoBreathe 3s ease-in-out 0.8s infinite;
  }

  .ace-elara-char {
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
    transform: translateY(16px) scale(0.3);
    transition: opacity 0.35s ease-out, transform 0.42s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .ace-elara-char.visible {
    opacity: 1;
    transform: translateY(0) scale(1);
    filter: drop-shadow(0 0 12px rgba(255, 200, 40, 0.4))
            drop-shadow(0 0 30px rgba(200, 134, 10, 0.2));
  }
</style>
