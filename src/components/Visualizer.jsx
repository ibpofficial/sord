import { useEffect, useRef } from "react";

function hexToRgba(hex, alpha) {
  const clean = (hex || "#e5a93c").replace("#", "");
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return `rgba(229, 169, 60, ${alpha.toFixed(3)})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

const WAVE_NODES = 72;

export default function Visualizer({
  isPlaying,
  primaryColor,
  secondaryColor,
  analyserRef,
  posterRef,
  burnRef,
  rippleMapRef,
  rippleTurbRef,
  playlistStripRef,
  borderRef,
  isHaryanvi = false,
  bpm = 118,
  energy = 0.82,
  currentTime = 0
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    isPlaying,
    primaryColor,
    secondaryColor,
    isHaryanvi,
    bpm,
    energy,
    currentTime
  });

  useEffect(() => {
    stateRef.current = {
      isPlaying,
      primaryColor,
      secondaryColor,
      isHaryanvi,
      bpm: bpm || 118,
      energy: energy ?? 0.82,
      currentTime
    };
  }, [isPlaying, primaryColor, secondaryColor, isHaryanvi, bpm, energy, currentTime]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobileLike =
      window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches;

    const freqData = new Uint8Array(128);
    // Physical damped spring-string state for the primary wave
    const waveY = new Float32Array(WAVE_NODES);
    const waveVy = new Float32Array(WAVE_NODES);

    let smoothLow = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let avgLow = 0.25;
    let prevLow = 0;
    let beatImpulse = 0;
    let dropBurst = 0;
    let dropDirX = 1;
    let dropDirY = 1;
    let phase = 0;
    let posterPhase = 0;
    let wavePhase = 0;
    let lastBeatIdx = -1;
    let smoothPosterScale = 1.16;
    let smoothPosterX = 0;
    let smoothPosterY = 0;
    let smoothFoldX = 0;
    let smoothFoldY = 0;
    let smoothVibX = 0;
    let smoothVibY = 0;
    let smoothVibGlow = 0;
    let smoothRipple = 0;
    let smoothFreqX = 0.012;
    let smoothFreqY = 0.022;
    let smoothBurn = 0;
    let mixLevel = 0;
    let continuousTime = stateRef.current.currentTime || 0;
    let lastFrameTime = performance.now();
    let rafId = null;

    // Fine ash & ember particles (scaled for mobile 60fps vs desktop)
    const particleCount = isMobileLike ? 75 : 220;
    const particles = Array.from({ length: particleCount }, (_, i) => {
      const isEmber = i % 3 !== 0; // ~67% glowing embers, ~33% drifting ash flakes
      const angle = ((i * 137.508) % 360) * (Math.PI / 180);
      return {
        x: (i * 0.0091 + 0.01) % 1,
        y: (i * 0.0237 + 0.03) % 1,
        angle,
        vx: 0,
        vy: 0,
        baseSpeed: isEmber ? 0.00042 + (i % 4) * 0.00018 : 0.00028 + (i % 3) * 0.00012,
        turbulenceOffset: i * 0.73,
        rx: isEmber ? 0.65 + (i % 4) * 0.28 : 0.8 + (i % 3) * 0.35,
        ry: isEmber ? 0.65 + (i % 4) * 0.28 : 0.45 + (i % 2) * 0.25,
        rot: (i * 0.9) % (Math.PI * 2),
        rotSpeed: ((i % 2 === 0 ? 1 : -1) * (0.01 + (i % 5) * 0.006)),
        isEmber,
        flickerOffset: i * 1.13
      };
    });

    const shockwaves = [];

    function resize() {
      const maxDpr = isMobileLike ? 1.25 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function drawPhysicsWave(w, baseY, color, alpha, lineWidth, fillGlow) {
      const startX = w * 0.04;
      const endX = w * 0.96;
      const span = endX - startX;

      ctx.save();
      if (!isMobileLike) {
        ctx.shadowColor = hexToRgba(color, 0.7);
        ctx.shadowBlur = 12;
      }
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = hexToRgba(color, alpha);

      let prevX = startX;
      let prevY = baseY + waveY[0];
      ctx.moveTo(prevX, prevY);

      for (let i = 1; i < WAVE_NODES; i += 1) {
        const x = startX + (i / (WAVE_NODES - 1)) * span;
        const y = baseY + waveY[i];
        const midX = (prevX + x) * 0.5;
        const midY = (prevY + y) * 0.5;
        ctx.quadraticCurveTo(prevX, prevY, midX, midY);
        prevX = x;
        prevY = y;
      }
      ctx.lineTo(endX, baseY + waveY[WAVE_NODES - 1]);
      ctx.stroke();

      if (fillGlow) {
        ctx.lineTo(endX, baseY + 48);
        ctx.lineTo(startX, baseY + 48);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, baseY - 48, 0, baseY + 48);
        grad.addColorStop(0, hexToRgba(color, alpha * 0.24));
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    }

    function drawHarmonicSilk(w, baseY, amp, cycles, speedOffset, color, alpha, lineWidth) {
      ctx.save();
      ctx.beginPath();
      const startX = w * 0.04;
      const endX = w * 0.96;
      const span = endX - startX;
      const steps = 96;

      for (let i = 0; i <= steps; i += 1) {
        const norm = i / steps;
        const x = startX + norm * span;
        const env = Math.sin(norm * Math.PI);
        const y =
          baseY +
          Math.sin(norm * cycles * Math.PI * 2 + phase * speedOffset) * amp * env +
          Math.cos(norm * (cycles * 1.6) * Math.PI * 2 - phase * speedOffset * 0.72) * (amp * 0.3) * env;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hexToRgba(color, alpha);
      ctx.lineWidth = lineWidth;
      if (!isMobileLike) {
        ctx.shadowColor = hexToRgba(color, 0.55);
        ctx.shadowBlur = 10;
      }
      ctx.stroke();
      ctx.restore();
    }

    function render() {
      rafId = window.requestAnimationFrame(render);
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      if (reducedMotion) {
        if (posterRef?.current) posterRef.current.style.transform = "scale(1.04)";
        if (rippleMapRef?.current) rippleMapRef.current.setAttribute("scale", "0");
        if (burnRef?.current) burnRef.current.style.opacity = "0";
        return;
      }

      const {
        isPlaying: playing,
        primaryColor: primary,
        secondaryColor: secondary,
        isHaryanvi: haryanviMode,
        bpm: songBpm,
        energy: songEnergy,
        currentTime: songTime
      } = stateRef.current;

      const analyser = analyserRef ? analyserRef.current : null;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastFrameTime) * 0.001);
      lastFrameTime = now;

      mixLevel += ((playing ? 1 : 0.12) - mixLevel) * 0.08;

      if (playing) {
        continuousTime += dt;
        if (Math.abs(continuousTime - songTime) > 0.45) {
          continuousTime = songTime;
        }
      } else {
        continuousTime = songTime;
      }

      const beatsPerSec = songBpm / 60;
      const beatFloat = continuousTime * beatsPerSec;
      const beatIndex = Math.floor(beatFloat);
      const beatFrac = beatFloat - beatIndex;
      const barPos = (beatFloat / 4) % 1;

      let low = 0;
      let mid = 0;
      let high = 0;
      let hasLiveAnalyser = false;

      if (playing && analyser) {
        analyser.getByteFrequencyData(freqData);
        let sumAll = 0;
        for (let i = 0; i < 6; i += 1) low += freqData[i];
        for (let i = 6; i < 28; i += 1) mid += freqData[i];
        for (let i = 28; i < 76; i += 1) high += freqData[i];
        for (let i = 0; i < 76; i += 1) sumAll += freqData[i];

        if (sumAll > 0) {
          hasLiveAnalyser = true;
          low = Math.pow(low / (6 * 255), 1.25);
          mid = Math.pow(mid / (22 * 255), 1.1);
          high = Math.pow(high / (48 * 255), 1.05);
        }
      }

      if (playing && !hasLiveAnalyser) {
        const kickHit = Math.exp(-beatFrac * 5.2);
        const offbeatSnare = Math.exp(-(((beatFloat + 0.5) % 1) * 6.4)) * (beatIndex % 2 === 1 ? 0.85 : 0.35);
        const phraseEnergy = 0.65 + 0.35 * Math.sin(barPos * Math.PI * 2 + continuousTime * 0.25);
        const dropBoost = beatIndex % 8 === 0 ? 1.18 : 1.0;

        low = Math.min(1, (0.14 + 0.82 * kickHit * dropBoost) * songEnergy * phraseEnergy);
        mid = Math.min(1, (0.16 + 0.62 * offbeatSnare + 0.22 * Math.sin(beatFloat * Math.PI)) * songEnergy);
        high = Math.min(1, (0.12 + 0.58 * Math.abs(Math.sin(beatFloat * Math.PI * 2))) * songEnergy);
      }

      const onset = low - prevLow;
      prevLow = low;
      avgLow += (low - avgLow) * 0.035;
      const isNewBeat = playing && beatIndex !== lastBeatIdx;
      if (isNewBeat) lastBeatIdx = beatIndex;

      if (playing && (onset > 0.055 || low > 0.68)) {
        const punch = Math.min(1, Math.max(onset * 3.8, low * 0.95));
        if (punch > beatImpulse) {
          beatImpulse = punch;
          if (punch > 0.52) {
            shockwaves.push({ r: 14, alpha: 0.44 * punch, speed: 3.8 + punch * 3.6 });
          }
          // Inject physical wave impulse into spring string on bass hit
          const hitNode = Math.floor(WAVE_NODES * (0.25 + ((beatIndex * 0.37) % 0.5)));
          for (let k = -4; k <= 4; k += 1) {
            const ni = hitNode + k;
            if (ni > 1 && ni < WAVE_NODES - 2) {
              const falloff = Math.cos((k / 5) * (Math.PI * 0.5));
              waveVy[ni] -= punch * 9.5 * falloff;
            }
          }
        }
      } else {
        beatImpulse *= 0.87;
      }

      // Detect bass drops / strong audio spikes relative to rolling bass average
      const dropDelta = low - avgLow;
      if (playing && (dropDelta > 0.14 || (onset > 0.085 && low > 0.52))) {
        const nextDrop = Math.min(1, Math.max(dropDelta * 3.2, onset * 4.5));
        if (nextDrop > dropBurst) {
          dropBurst = nextDrop;
          const dirAngle = ((beatIndex * 137.5 + phase * 57) % 360) * (Math.PI / 180);
          dropDirX = Math.cos(dirAngle);
          dropDirY = Math.sin(dirAngle);
        }
      } else {
        dropBurst *= 0.89;
      }

      smoothLow += (low - smoothLow) * (low > smoothLow ? 0.38 : 0.14);
      smoothMid += (mid - smoothMid) * (mid > smoothMid ? 0.34 : 0.16);
      smoothHigh += (high - smoothHigh) * (high > smoothHigh ? 0.34 : 0.18);

      const tempoFactor = songBpm / 116;
      const intensity = smoothLow * 0.5 + smoothMid * 0.3 + smoothHigh * 0.2;
      phase += playing ? (0.02 + intensity * 0.052 + beatImpulse * 0.032) * tempoFactor : 0.004;
      posterPhase += playing
        ? (0.012 + songEnergy * 0.014 + intensity * 0.042 + dropBurst * 0.028) * tempoFactor
        : 0.003;
      wavePhase += playing ? (0.025 + smoothLow * 0.05 + smoothHigh * 0.04) * tempoFactor : 0.005;

      // Update 1D spring-wave physics
      const tension = 0.22;
      const spread = 0.24;
      const damping = 0.915;
      for (let i = 1; i < WAVE_NODES - 1; i += 1) {
        const norm = i / (WAVE_NODES - 1);
        const env = Math.sin(norm * Math.PI);
        const targetOffset = playing
          ? Math.sin(norm * 2.8 * Math.PI + phase * 1.1) * (8 + smoothLow * 26) * env * mixLevel
          : Math.sin(norm * 2.4 * Math.PI + phase) * 3 * env;
        const accel = -tension * (waveY[i] - targetOffset) + spread * (waveY[i - 1] + waveY[i + 1] - 2 * waveY[i]);
        waveVy[i] = (waveVy[i] + accel) * damping;
      }
      for (let i = 1; i < WAVE_NODES - 1; i += 1) {
        waveY[i] += waveVy[i];
      }
      waveY[0] = 0;
      waveY[WAVE_NODES - 1] = 0;

      // 1. Dynamic Poster Waves (desktop only; boosted fluid water waves for Haryanvi)
      if (!isMobileLike && rippleMapRef?.current) {
        const waterBoost = haryanviMode ? 1.65 : 1;
        const targetRipple = playing
          ? (beatImpulse * 26 + smoothLow * 18 - smoothHigh * 4) * songEnergy * waterBoost
          : 0;
        smoothRipple += (Math.max(0, targetRipple) - smoothRipple) * 0.2;
        rippleMapRef.current.setAttribute("scale", smoothRipple.toFixed(2));
      }
      if (!isMobileLike && rippleTurbRef?.current && playing) {
        const targetFx = (haryanviMode ? 0.011 : 0.009) + smoothHigh * 0.013 - smoothLow * 0.003;
        const targetFy = (haryanviMode ? 0.02 : 0.016) + smoothHigh * 0.018 + Math.cos(wavePhase * 0.45) * 0.004;
        smoothFreqX += (Math.max(0.004, targetFx) - smoothFreqX) * 0.16;
        smoothFreqY += (Math.max(0.008, targetFy) - smoothFreqY) * 0.16;
        rippleTurbRef.current.setAttribute(
          "baseFrequency",
          `${smoothFreqX.toFixed(4)} ${smoothFreqY.toFixed(4)}`
        );
      }

      // 2. Film-Burn / Solar Flare overlay (warmer & stronger fire glow on Haryanvi)
      if (burnRef?.current) {
        const burnBoost = haryanviMode ? 1.35 : 1;
        const targetBurn = playing
          ? Math.min(0.78, (beatImpulse * 0.48 + smoothLow * 0.3) * songEnergy * burnBoost)
          : 0;
        smoothBurn += (targetBurn - smoothBurn) * 0.16;
        burnRef.current.style.opacity = smoothBurn.toFixed(3);
        burnRef.current.style.transform = `scale(${(1 + smoothBurn * 0.16).toFixed(3)})`;
      }

      // 2b. Soft, smooth bass-reactive border vibration (no harsh jumps)
      if (borderRef?.current) {
        const targetVibAmp =
          haryanviMode && playing
            ? (beatImpulse * 1.9 + dropBurst * 1.4 + smoothLow * 1.1) * songEnergy
            : 0;
        const targetVx = Math.sin(now * 0.022) * targetVibAmp;
        const targetVy = Math.cos(now * 0.031) * targetVibAmp;
        const targetGlow =
          haryanviMode && playing
            ? Math.min(0.72, 0.22 + beatImpulse * 0.32 + smoothLow * 0.22)
            : 0;

        smoothVibX += (targetVx - smoothVibX) * 0.14;
        smoothVibY += (targetVy - smoothVibY) * 0.14;
        smoothVibGlow += (targetGlow - smoothVibGlow) * 0.12;

        if (smoothVibGlow > 0.01) {
          borderRef.current.style.transform = `translate3d(${smoothVibX.toFixed(2)}px, ${smoothVibY.toFixed(2)}px, 0)`;
          borderRef.current.style.boxShadow = `inset 0 0 ${(20 + smoothVibGlow * 28).toFixed(0)}px ${hexToRgba(primary, smoothVibGlow)}, inset 0 0 ${(6 + smoothVibGlow * 8).toFixed(0)}px rgba(255, 92, 27, ${Math.min(0.7, smoothVibGlow + 0.1).toFixed(2)})`;
        } else {
          borderRef.current.style.transform = "translate3d(0px, 0px, 0)";
          borderRef.current.style.boxShadow = "none";
        }
      }

      // 3. Fluid Motion Poster (generous here-and-there & up-and-down drift + breathing zoom, zero sudden cuts)
      if (posterRef?.current) {
        const panAmpX = playing ? (46 + intensity * 26) * (0.75 + songEnergy * 0.25) : 18;
        const panAmpY = playing ? (30 + intensity * 18) * (0.75 + songEnergy * 0.25) : 12;
        const panX =
          (Math.sin(posterPhase * 0.48) * 0.7 + Math.cos(posterPhase * 0.29) * 0.3) * panAmpX;
        const panY =
          (Math.cos(posterPhase * 0.43) * 0.7 + Math.sin(posterPhase * 0.24) * 0.3) * panAmpY;

        // Soft, continuous micro-sway on bass without discontinuous beat-wrap snaps
        const softSway = playing ? (beatImpulse * 5.0 + smoothLow * 4.2) * songEnergy : 0;
        const swayX = Math.sin(posterPhase * 2.2) * softSway;
        const swayY = Math.cos(posterPhase * 1.8) * softSway;

        const targetX = panX + swayX;
        const targetY = panY + swayY + (playing ? smoothLow * 8 - smoothHigh * 5 : 0);

        // Smooth Ken Burns + bass zoom (1.16 base scale keeps edges covered during wide 60px+ pans)
        const breathZoom = Math.sin(posterPhase * 0.38) * 0.045;
        const targetScale = playing
          ? 1.16 + breathZoom + smoothLow * 0.055 + beatImpulse * 0.022 * songEnergy - smoothHigh * 0.015
          : 1.12 + Math.sin(now * 0.0006) * 0.018;

        const targetFoldX = playing
          ? Math.sin(posterPhase * 0.48) * (3.2 * songEnergy)
          : 0;
        const targetFoldY = playing
          ? Math.cos(posterPhase * 0.41) * (3.6 * songEnergy)
          : 0;

        smoothPosterX += (targetX - smoothPosterX) * 0.055;
        smoothPosterY += (targetY - smoothPosterY) * 0.055;
        smoothPosterScale += (targetScale - smoothPosterScale) * 0.055;
        smoothFoldX += (targetFoldX - smoothFoldX) * 0.05;
        smoothFoldY += (targetFoldY - smoothFoldY) * 0.05;

        posterRef.current.style.transform = isMobileLike
          ? `translate3d(${smoothPosterX.toFixed(2)}px, ${smoothPosterY.toFixed(2)}px, 0) scale(${smoothPosterScale.toFixed(4)})`
          : `perspective(1200px) rotateX(${smoothFoldX.toFixed(2)}deg) rotateY(${smoothFoldY.toFixed(2)}deg) translate3d(${smoothPosterX.toFixed(2)}px, ${smoothPosterY.toFixed(2)}px, 0) scale(${smoothPosterScale.toFixed(4)})`;
      }

      const baseY = h - (w < 640 ? 128 : 122);

      // 3b. Individual staggered bounce on playlist icons when bass drop hits
      if (playlistStripRef?.current) {
        const tiles = playlistStripRef.current.children;
        const dropForce = playing ? Math.min(1.25, dropBurst * 1.15 + beatImpulse * 0.55) * songEnergy : 0;
        for (let i = 0; i < tiles.length; i += 1) {
          const tile = tiles[i];
          if (dropForce > 0.04) {
            const wave = Math.abs(Math.sin(beatFloat * Math.PI * 1.25 + i * 1.37));
            const lift = -(2 + wave * 14 * dropForce);
            const pop = 1 + wave * 0.12 * dropForce;
            const tilt = Math.sin(beatFloat * Math.PI + i * 2.1) * (3.2 * dropForce);
            tile.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0) scale(${pop.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`;
          } else if (tile.style.transform) {
            tile.style.transform = "";
          }
        }
      }

      // Sub-bass atmospheric bloom
      if (smoothLow > 0.02) {
        const radius = Math.max(w, h) * (0.25 + smoothLow * 0.28 + beatImpulse * 0.12);
        const grad = ctx.createRadialGradient(w * 0.5, baseY, 8, w * 0.5, baseY, radius);
        grad.addColorStop(0, hexToRgba(primary, (0.16 + smoothLow * 0.28) * mixLevel));
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Beat-triggered expanding shockwave rings
      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = shockwaves[i];
        sw.r += sw.speed;
        sw.alpha *= 0.94;
        if (sw.alpha < 0.015) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(w * 0.5, baseY, sw.r * 2.3, sw.r * 0.45, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(primary, sw.alpha * mixLevel);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // 4. Refined Physics-Driven Silk Wave Visualizer (primary spring wave + 2 clean harmonic ribbons)
      drawPhysicsWave(w, baseY, primary, 0.86 + smoothLow * 0.14, 2.6, true);
      drawHarmonicSilk(w, baseY, (8 + smoothMid * 28) * mixLevel, 2.4, -1.3, secondary, 0.68 + smoothMid * 0.28, 1.8);
      drawHarmonicSilk(w, baseY, (5 + smoothHigh * 22) * mixLevel, 4.2, 1.8, "#ffffff", 0.54 + smoothHigh * 0.36, 1.2);

      // 5. Omni-Directional 360° Particles (boosted fire ash & embers for Haryanvi)
      const fireBoost = haryanviMode ? 1.4 : 1;
      const speedScalar = playing
        ? (0.45 + smoothLow * 2.6 + smoothMid * 1.9 + beatImpulse * 4.8) * tempoFactor * fireBoost
        : 0.16;

      // Global beat-driven wind direction rotates smoothly across all 4 directions
      const globalFlowAngle = phase * 0.45 + (beatIndex % 4) * (Math.PI * 0.5);
      const globalPush = playing ? beatImpulse * 0.0014 * fireBoost : 0;

      particles.forEach((p, idx) => {
        p.angle += Math.sin(phase * 0.9 + p.turbulenceOffset) * 0.022 * (0.5 + smoothMid * 1.8);
        p.rot += p.rotSpeed * (0.6 + intensity * 1.6);

        const targetVx =
          Math.cos(p.angle) * p.baseSpeed * speedScalar +
          Math.cos(globalFlowAngle) * globalPush;
        const targetVy =
          Math.sin(p.angle) * p.baseSpeed * speedScalar +
          Math.sin(globalFlowAngle) * globalPush -
          (p.isEmber && playing ? 0.00028 * fireBoost * (0.5 + smoothLow * 1.5) : 0);

        p.vx += (targetVx - p.vx) * 0.14;
        p.vy += (targetVy - p.vy) * 0.14;
        p.x += p.vx;
        p.y += p.vy;

        if (p.x > 1.04) p.x = -0.04;
        if (p.x < -0.04) p.x = 1.04;
        if (p.y < -0.04) p.y = 1.04;
        if (p.y > 1.04) p.y = -0.04;

        const px = p.x * w;
        const py = p.y * h;
        const flicker =
          0.48 +
          0.32 * Math.sin(phase * 2.4 + p.flickerOffset) +
          0.2 * Math.cos(phase * 4.1 + p.flickerOffset * 1.7);

        const sizeMult = (0.85 + smoothLow * 0.45 + beatImpulse * 0.35) * (haryanviMode ? 1.22 : 1);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot);

        if (p.isEmber) {
          const emberColor =
            haryanviMode && idx % 3 === 0
              ? "#ff5c1b"
              : idx % 5 === 0
                ? "#fff3d1"
                : idx % 2 === 0
                  ? primary
                  : secondary;
          const alpha =
            Math.min(0.95, (playing ? 0.42 + intensity * 0.38 + beatImpulse * 0.28 : 0.22) * flicker * (haryanviMode ? 1.18 : 1));
          ctx.fillStyle = hexToRgba(emberColor, alpha * 0.32);
          ctx.beginPath();
          ctx.arc(0, 0, p.rx * sizeMult * 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = hexToRgba(emberColor, alpha);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx * sizeMult, p.ry * sizeMult, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Subtle realistic ash flake (denser & warmer on Haryanvi)
          const ashAlpha = Math.min(haryanviMode ? 0.62 : 0.45, (playing ? 0.22 + intensity * 0.22 : 0.12) * flicker);
          ctx.fillStyle = idx % 2 === 0 ? `rgba(224, 218, 208, ${ashAlpha.toFixed(3)})` : `rgba(165, 148, 136, ${ashAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.rx * sizeMult, p.ry * sizeMult, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
    }

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [analyserRef, posterRef, burnRef, rippleMapRef, rippleTurbRef, playlistStripRef, borderRef]);

  return <canvas ref={canvasRef} className="audio-visualizer" aria-hidden="true" />;
}
