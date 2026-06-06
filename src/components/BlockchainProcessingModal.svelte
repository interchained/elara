<!-- SPDX-License-Identifier: GPL-3.0-or-later | Copyright (C) 2026 Interchained LLC <dev@interchained.org> — Mark Evans -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  
  export let currentState: 'syncing' | 'privacy' | 'optimizing' | 'building' = 'syncing';
  
  const isAndroidSkin = typeof document !== 'undefined' && document.documentElement.classList.contains('android-skin');
  
  type ProcessingState = {
    key: typeof currentState;
    icon: string;
    message: string;
    color: string;
  };
  
  const states: ProcessingState[] = [
    { key: 'syncing', icon: '🔄', message: 'Syncing UTXOs...', color: '#00F0FF' },
    { key: 'privacy', icon: '🛡️', message: 'Applying privacy techniques...', color: '#FFD700' },
    { key: 'optimizing', icon: '⚡', message: 'Optimizing transaction...', color: '#00FF88' },
    { key: 'building', icon: '🔒', message: 'Building secure payload...', color: '#FF6B6B' }
  ];
  
  let particles: Array<{ x: number; y: number; vx: number; vy: number; size: number }> = [];
  let nodes: Array<{ x: number; y: number; pulseDelay: number }> = [];
  let connections: Array<{ from: number; to: number; progress: number }> = [];
  let animationFrame: number;
  
  // Get current state data
  $: currentStateData = states.find(s => s.key === currentState) || states[0];
  
  onMount(() => {
    // Initialize blockchain nodes
    nodes = Array.from({ length: 8 }, (_, i) => ({
      x: 50 + Math.cos((i / 8) * Math.PI * 2) * 35,
      y: 50 + Math.sin((i / 8) * Math.PI * 2) * 35,
      pulseDelay: i * 0.15
    }));
    
    // Create connections between nodes
    connections = [];
    for (let i = 0; i < nodes.length; i++) {
      const next = (i + 1) % nodes.length;
      connections.push({ from: i, to: next, progress: 0 });
      if (i < nodes.length - 2) {
        const opposite = (i + 3) % nodes.length;
        connections.push({ from: i, to: opposite, progress: 0 });
      }
    }
    
    // Initialize particles
    particles = Array.from({ length: 25 }, () => ({
      x: Math.random() * 100,
      y: Math.random() * 100,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      size: 2 + Math.random() * 3
    }));
    
    // Animate particles
    const animate = () => {
      particles = particles.map(p => {
        let newX = p.x + p.vx;
        let newY = p.y + p.vy;
        let newVx = p.vx;
        let newVy = p.vy;
        
        if (newX < 0 || newX > 100) newVx *= -1;
        if (newY < 0 || newY > 100) newVy *= -1;
        
        return { ...p, x: newX, y: newY, vx: newVx, vy: newVy };
      });
      
      // Animate connection progress
      connections = connections.map(c => ({
        ...c,
        progress: (c.progress + 0.02) % 1
      }));
      
      animationFrame = requestAnimationFrame(animate);
    };
    
    animationFrame = requestAnimationFrame(animate);
  });
  
  onDestroy(() => {
    if (animationFrame) {
      cancelAnimationFrame(animationFrame);
    }
  });
</script>

<div class="modal-overlay" transition:fade={{ duration: 200 }} data-testid="modal-blockchain-processing">
  <div class="modal-container">
    <!-- Honeycomb Background Pattern -->
    <svg class="honeycomb-pattern" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="processing-glow">
          <feGaussianBlur stdDeviation={isAndroidSkin ? 0 : 4} result="coloredBlur"/>
          <feMerge>
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        
        <pattern id="hex-pattern" x="0" y="0" width="80" height="69" patternUnits="userSpaceOnUse">
          <polygon 
            points="40,0 74.6,20 74.6,49 40,69 5.4,49 5.4,20" 
            fill="none" 
            stroke="rgba(255, 215, 0, 0.15)" 
            stroke-width="1.5"
            filter="url(#processing-glow)"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hex-pattern)"/>
    </svg>
    
    <!-- Blockchain Network Visualization -->
    <svg class="blockchain-network" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <!-- Connection Lines -->
      {#each connections as conn}
        {@const fromNode = nodes[conn.from]}
        {@const toNode = nodes[conn.to]}
        <line
          x1={fromNode.x}
          y1={fromNode.y}
          x2={toNode.x}
          y2={toNode.y}
          class="connection-line"
          style="opacity: {0.2 + conn.progress * 0.3}"
        />
        
        <!-- Traveling data packet -->
        <circle
          cx={fromNode.x + (toNode.x - fromNode.x) * conn.progress}
          cy={fromNode.y + (toNode.y - fromNode.y) * conn.progress}
          r="1"
          fill="{currentStateData.color}"
          opacity={conn.progress < 0.5 ? conn.progress * 2 : (1 - conn.progress) * 2}
          filter="url(#processing-glow)"
        />
      {/each}
      
      <!-- Nodes -->
      {#each nodes as node, i}
        <circle
          cx={node.x}
          cy={node.y}
          r="3"
          class="blockchain-node"
          style="animation-delay: {node.pulseDelay}s"
          fill="{currentStateData.color}"
        />
      {/each}
    </svg>
    
    <!-- Floating Gold Particles -->
    <div class="particles-container">
      {#each particles as particle}
        <div
          class="gold-particle"
          style="
            left: {particle.x}%;
            top: {particle.y}%;
            width: {particle.size}px;
            height: {particle.size}px;
          "
        ></div>
      {/each}
    </div>
    
    <!-- Content -->
    <div class="modal-content">
      <div class="state-icon" style="color: {currentStateData.color}">
        {currentStateData.icon}
      </div>
      
      <h3 class="state-message" data-testid="text-processing-state">
        {currentStateData.message}
      </h3>
      
      <div class="progress-bar">
        <div 
          class="progress-fill" 
          style="background: linear-gradient(90deg, {currentStateData.color}, rgba(255, 215, 0, 0.8))"
        ></div>
      </div>
      
      <p class="state-description">
        Building your transaction with banking-grade security
      </p>
    </div>
  </div>
</div>

<style>
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.97);
    backdrop-filter: blur(30px);
    z-index: 3000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  :global(.android-skin) .modal-overlay {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    background: rgba(5, 5, 8, 0.97) !important;
  }

  :global(.android-skin) .modal-container {
    background: rgba(12, 12, 16, 0.98) !important;
    border: 1px solid rgba(255, 215, 0, 0.2) !important;
    box-shadow:
      0 8px 30px rgba(0, 0, 0, 0.35),
      0 2px 8px rgba(0, 0, 0, 0.2),
      0 0 40px rgba(212, 168, 67, 0.06) !important;
  }

  :global(.android-skin) .honeycomb-pattern {
    opacity: 0.12 !important;
    animation: none !important;
  }

  :global(.android-skin) .blockchain-node {
    filter: none !important;
  }

  :global(.android-skin) .gold-particle {
    box-shadow: none !important;
    opacity: 0.3 !important;
  }
  
  .modal-container {
    position: relative;
    background: linear-gradient(135deg, rgba(10, 14, 26, 0.98), rgba(20, 24, 36, 0.98));
    border: 2px solid rgba(255, 215, 0, 0.3);
    border-radius: 32px;
    padding: 48px 32px;
    max-width: 420px;
    width: 100%;
    overflow: hidden;
    box-shadow: 
      0 0 60px rgba(255, 215, 0, 0.2),
      0 30px 80px rgba(0, 0, 0, 0.6);
  }
  
  .honeycomb-pattern {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0.6;
    animation: patternPulse 4s ease-in-out infinite;
    pointer-events: none;
  }
  
  @keyframes patternPulse {
    0%, 100% { opacity: 0.4; transform: scale(1); }
    50% { opacity: 0.7; transform: scale(1.02); }
  }
  
  .blockchain-network {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0.8;
    pointer-events: none;
  }
  
  .connection-line {
    stroke: rgba(255, 215, 0, 0.4);
    stroke-width: 0.5;
    animation: lineGlow 2s ease-in-out infinite;
  }
  
  @keyframes lineGlow {
    0%, 100% { stroke-opacity: 0.2; }
    50% { stroke-opacity: 0.5; }
  }
  
  .blockchain-node {
    filter: url(#processing-glow);
    animation: nodePulse 2s ease-in-out infinite;
  }
  
  @keyframes nodePulse {
    0%, 100% { r: 3; opacity: 0.6; }
    50% { r: 4; opacity: 1; }
  }
  
  .particles-container {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  
  .gold-particle {
    position: absolute;
    background: radial-gradient(circle, rgba(255, 215, 0, 0.8), transparent);
    border-radius: 50%;
    animation: particleGlow 3s ease-in-out infinite;
    box-shadow: 0 0 15px rgba(255, 215, 0, 0.6);
  }
  
  @keyframes particleGlow {
    0%, 100% { opacity: 0.3; transform: scale(1); }
    50% { opacity: 0.9; transform: scale(1.5); }
  }
  
  .modal-content {
    position: relative;
    z-index: 10;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
  }
  
  .state-icon {
    font-size: 64px;
    animation: iconPulse 1.5s ease-in-out infinite;
    filter: drop-shadow(0 0 20px currentColor);
  }
  
  @keyframes iconPulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.1); }
  }
  
  .state-message {
    font-size: 24px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0;
    animation: textGlow 2s ease-in-out infinite;
  }
  
  @keyframes textGlow {
    0%, 100% { text-shadow: 0 0 10px rgba(255, 215, 0, 0.3); }
    50% { text-shadow: 0 0 20px rgba(255, 215, 0, 0.6); }
  }
  
  .progress-bar {
    width: 100%;
    height: 6px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    overflow: hidden;
    position: relative;
  }
  
  .progress-fill {
    position: absolute;
    top: 0;
    left: 0;
    height: 100%;
    width: 100%;
    border-radius: 10px;
    animation: progressFlow 1.5s ease-in-out infinite;
    box-shadow: 0 0 15px rgba(255, 215, 0, 0.5);
  }
  
  @keyframes progressFlow {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(100%); }
  }
  
  .state-description {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0;
    opacity: 0.7;
    animation: descriptionFade 3s ease-in-out infinite;
  }
  
  @keyframes descriptionFade {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 0.9; }
  }
</style>
