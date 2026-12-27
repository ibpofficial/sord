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

export default function Visualizer({
  isPlaying,
  primaryColor,
  secondaryColor,
  analyserRef,
  posterRef,
  bpm = 110,
  energy = 0.75,
  currentTime = 0
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    isPlaying,
    primaryColor,
    secondaryColor,
    bpm,
    energy,
    currentTime,
    lastSyncTime: performance.now()
  });

  useEffect(() => {
    stateRef.current = {
      isPlaying,
      primaryColor,
      secondaryColor,
      bpm: bpm || 110,
      energy: energy ?? 0.75,
      currentTime,
      lastSyncTime: performance.now()
    };
  }, [isPlaying, primaryColor, secondaryColor, bpm, energy, currentTime]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const freqData = new Uint8Array(128);
    let smoothLow = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let prevLow = 0;
    let beatImpulse = 0;
    let phase = 0;
    let lastBeatIndex = -1;
    let smoothPosterScale = 1.045;
    let smoothPosterX = 0;
    let smoothPosterY = 0;
    let continuousTime = stateRef.current.currentTime || 0;
    let lastFrameTime = performance.now();
    let rafId = null;

    // 88 multi-depth particles (deep bokeh, mid embers, crisp sparks)
    const particles = Array.from({ length: 88 }, (_, i) => {
      const layer = i % 3; // 0: background bokeh, 1: mid ember, 2: foreground spark
      return {
        x: (i * 0.0193 + 0.03) % 1,
        y: (i * 0.0371 + 0.1) % 1,
        vx: ((i % 9) - 4) * 0.00014,
        baseSpeed: layer === 0 ? 0.00022 : layer === 1 ? 0.00048 : 0.00075,
        r: layer === 0 ? 3.2 + (i % 4) * 1.4 : layer === 1 ? 1.6 + (i % 3) * 0.6 : 0.9 + (i % 2) * 0.5,
        layer,
        twinkleOffset: i * 0.55
      };
    });

    // Expanding beat pulse rings
    const shockwaves = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function drawSilkWave(w, baseY, amp, freq, speedOffset, color, alpha, lineWidth) {
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = hexToRgba(color, alpha);

      const startX = w * 0.05;
      const endX = w * 0.95;
      const span = endX - startX;
      const steps = 100;

      for (let i = 0; i <= steps; i += 1) {
        const norm = i / steps;
        const x = startX + norm * span;
        const envelope = Math.sin(norm * Math.PI);
        const yOffset =
          Math.sin(norm * freq * Math.PI * 2 + phase * speedOffset) * amp * envelope +
          Math.cos(norm * (freq * 1.65) * Math.PI * 2 - phase * speedOffset * 0.75) *
            (amp * 0.35) *
            envelope;
        const y = baseY + yOffset;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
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
        return;
      }

      const {
        isPlaying: playing,
        primaryColor: primary,
        secondaryColor: secondary,
        bpm: songBpm,
        energy: songEnergy,
        currentTime: songTime,
        lastSyncTime
      } = stateRef.current;

      const analyser = analyserRef ? analyserRef.current : null;
      let low = 0;
      let mid = 0;
      let high = 0;

      // Continuous smooth song-clock (only resync on large drift like seeking)
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastFrameTime) * 0.001);
      lastFrameTime = now;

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

      if (playing && analyser) {
        analyser.getByteFrequencyData(freqData);
        for (let i = 0; i < 8; i += 1) low += freqData[i];
        for (let i = 8; i < 36; i += 1) mid += freqData[i];
        for (let i = 36; i < 88; i += 1) high += freqData[i];
        low /= 8 * 255;
        mid /= 28 * 255;
        high /= 52 * 255;
      } else if (playing) {
        // Locked 1:1 to the active song's BPM & energy profile
        const kickCurve = Math.exp(-beatFrac * 4.8);
        const halfBeatFrac = (beatFloat * 2) % 1;
        const snareCurve = Math.exp(-halfBeatFrac * 6.0) * 0.55;
        const phraseMod = 0.72 + 0.28 * Math.sin(continuousTime * 0.45);

        low = (0.18 + 0.78 * kickCurve) * songEnergy * phraseMod;
        mid = (0.16 + 0.55 * snareCurve + 0.2 * Math.sin(beatFloat * Math.PI)) * songEnergy;
        high = (0.14 + 0.52 * Math.abs(Math.sin(beatFloat * Math.PI * 2))) * songEnergy;
      }

      const onset = Math.max(0, low - prevLow);
      prevLow = low;

      if (playing && (onset > 0.05 || beatIndex !== lastBeatIndex)) {
        lastBeatIndex = beatIndex;
        beatImpulse = Math.min(1, Math.max(beatImpulse, 0.45 + songEnergy * 0.55));
        if (beatIndex % 2 === 0) {
          shockwaves.push({ r: 16, alpha: 0.45 * songEnergy, speed: 3.5 + songEnergy * 3 });
        }
      } else {
        beatImpulse *= 0.9;
      }

      smoothLow += (low - smoothLow) * 0.2;
      smoothMid += (mid - smoothMid) * 0.22;
      smoothHigh += (high - smoothHigh) * 0.25;

      // Speed matched to song BPM & energy
      const tempoFactor = songBpm / 110;
      phase += playing ? (0.022 + smoothMid * 0.05 + beatImpulse * 0.03) * tempoFactor : 0.002;

      // Smooth damped-spring poster bounce & wave (zero cuts or snaps)
      if (posterRef?.current) {
        const targetAmp = playing ? (smoothLow * 5.0 + beatImpulse * 3.5) * (0.7 + songEnergy * 0.35) : 0;
        const targetX = playing ? Math.sin(beatFloat * Math.PI * 0.5) * targetAmp : 0;
        const targetY = playing ? Math.cos(beatFloat * Math.PI) * (targetAmp * 0.85) : 0;
        const targetScale = playing ? 1.045 + smoothLow * 0.022 + beatImpulse * 0.01 : 1.04;

        smoothPosterX += (targetX - smoothPosterX) * 0.1;
        smoothPosterY += (targetY - smoothPosterY) * 0.1;
        smoothPosterScale += (targetScale - smoothPosterScale) * 0.09;

        posterRef.current.style.transform = `translate3d(${smoothPosterX.toFixed(2)}px, ${smoothPosterY.toFixed(2)}px, 0) scale(${smoothPosterScale.toFixed(4)})`;
      }

      const baseY = h - (w < 640 ? 138 : 128);

      // 1. Sub-bass atmospheric bloom
      if (smoothLow > 0.02) {
        const radius = Math.max(w, h) * (0.24 + smoothLow * 0.22 + beatImpulse * 0.08);
        const grad = ctx.createRadialGradient(w * 0.5, baseY, 8, w * 0.5, baseY, radius);
        grad.addColorStop(0, hexToRgba(primary, 0.16 + smoothLow * 0.24));
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Beat-triggered expanding shockwave rings
      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = shockwaves[i];
        sw.r += sw.speed;
        sw.alpha *= 0.95;
        if (sw.alpha < 0.015) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(w * 0.5, baseY, sw.r * 2.2, sw.r * 0.45, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(primary, sw.alpha);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Four layered silk harmonic waves (Lows, Mids, Highs)
      drawSilkWave(w, baseY, 10 + smoothLow * 38 + beatImpulse * 12, 1.4, 1.0, primary, 0.78 + smoothLow * 0.22, 2.6);
      drawSilkWave(w, baseY, 8 + smoothMid * 28, 2.6, -1.35, secondary, 0.68 + smoothMid * 0.28, 1.9);
      drawSilkWave(w, baseY, 5 + smoothHigh * 22, 4.4, 1.9, "#ffffff", 0.58 + smoothHigh * 0.38, 1.3);
      drawSilkWave(w, baseY - 6, 4 + smoothLow * 16, 0.9, 0.65, primary, 0.35 + beatImpulse * 0.3, 1.0);

      // 4. 88 Beat-locked multi-layer particles with glowing embers & spark trails
      const speedMult = playing ? (0.75 + smoothMid * 2.8 + beatImpulse * 5.8) * tempoFactor : 0.14;
      particles.forEach((p, idx) => {
        p.y -= p.baseSpeed * speedMult;
        p.x += p.vx * (playing ? 1 + smoothHigh * 2.8 : 0.2);
        if (p.y < -0.05) p.y = 1.04;
        if (p.x < 0) p.x = 1;
        if (p.x > 1) p.x = 0;

        const px = p.x * w;
        const py = p.y * h;
        const twinkle = 0.55 + 0.45 * Math.sin(phase * 1.5 + p.twinkleOffset);
        const radius = p.r * (0.9 + smoothHigh * 0.75 + beatImpulse * 0.65);
        const pColor = idx % 3 === 0 ? "#ffffff" : idx % 2 === 0 ? secondary : primary;
        const layerAlpha = p.layer === 0 ? 0.24 : p.layer === 1 ? 0.6 : 0.88;
        const finalAlpha = layerAlpha * (playing ? 0.52 + smoothHigh * 0.38 + beatImpulse * 0.22 : 0.25) * twinkle;

        ctx.save();
        if (p.layer === 2 && playing) {
          // Soft spark tail on foreground particles
          const tailLen = 8 + beatImpulse * 16 + smoothHigh * 10;
          const tailGrad = ctx.createLinearGradient(px, py, px, py + tailLen);
          tailGrad.addColorStop(0, hexToRgba(pColor, finalAlpha * 0.85));
          tailGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = Math.max(1, radius * 0.9);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px, py + tailLen);
          ctx.stroke();
        }

        if (p.layer !== 0) {
          ctx.shadowColor = hexToRgba(pColor, 0.75);
          ctx.shadowBlur = 10;
        }
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(pColor, finalAlpha);
        ctx.fill();
        ctx.restore();
      });
    }

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [analyserRef, posterRef]);

  return <canvas ref={canvasRef} className="audio-visualizer" aria-hidden="true" />;
}
