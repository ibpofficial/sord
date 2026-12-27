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
  burnRef,
  rippleMapRef,
  rippleTurbRef,
  bpm = 118,
  energy = 0.82,
  currentTime = 0
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    isPlaying,
    primaryColor,
    secondaryColor,
    bpm,
    energy,
    currentTime
  });

  useEffect(() => {
    stateRef.current = {
      isPlaying,
      primaryColor,
      secondaryColor,
      bpm: bpm || 118,
      energy: energy ?? 0.82,
      currentTime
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
    let smoothPosterScale = 1.06;
    let smoothPosterX = 0;
    let smoothPosterY = 0;
    let smoothFoldX = 0;
    let smoothFoldY = 0;
    let smoothRipple = 0;
    let smoothBurn = 0;
    let mixLevel = 0;
    let continuousTime = stateRef.current.currentTime || 0;
    let lastFrameTime = performance.now();
    let rafId = null;

    const particles = Array.from({ length: 100 }, (_, i) => {
      const layer = i % 3;
      return {
        x: (i * 0.0173 + 0.02) % 1,
        y: (i * 0.0391 + 0.08) % 1,
        swayAmp: 0.00032 + (i % 5) * 0.00012,
        swayOffset: i * 0.65,
        baseSpeed: layer === 0 ? 0.00022 : layer === 1 ? 0.00048 : 0.0008,
        r: layer === 0 ? 4.4 + (i % 4) * 1.8 : layer === 1 ? 1.8 + (i % 3) * 0.7 : 1.0 + (i % 2) * 0.55,
        layer,
        twinkleOffset: i * 0.55
      };
    });

    const shockwaves = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function drawSilkWave(w, baseY, amp, freq, speedOffset, color, alpha, lineWidth, fillGlow = false) {
      ctx.save();
      ctx.shadowColor = hexToRgba(color, 0.75);
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = hexToRgba(color, alpha);

      const startX = w * 0.04;
      const endX = w * 0.96;
      const span = endX - startX;
      const steps = 110;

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

      if (fillGlow) {
        ctx.lineTo(endX, baseY + 42);
        ctx.lineTo(startX, baseY + 42);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + 42);
        grad.addColorStop(0, hexToRgba(color, alpha * 0.22));
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fill();
      }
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
        bpm: songBpm,
        energy: songEnergy,
        currentTime: songTime
      } = stateRef.current;

      const analyser = analyserRef ? analyserRef.current : null;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastFrameTime) * 0.001);
      lastFrameTime = now;

      mixLevel += ((playing ? 1 : 0.15) - mixLevel) * 0.06;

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

      let low = 0;
      let mid = 0;
      let high = 0;

      if (playing && analyser) {
        analyser.getByteFrequencyData(freqData);
        for (let i = 0; i < 8; i += 1) low += freqData[i];
        for (let i = 8; i < 36; i += 1) mid += freqData[i];
        for (let i = 36; i < 88; i += 1) high += freqData[i];
        low /= 8 * 255;
        mid /= 28 * 255;
        high /= 52 * 255;
      } else if (playing) {
        const kickCurve = Math.exp(-beatFrac * 4.5);
        const halfBeatFrac = (beatFloat * 2) % 1;
        const snareCurve = Math.exp(-halfBeatFrac * 5.8) * 0.55;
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
          shockwaves.push({ r: 14, alpha: 0.48 * songEnergy, speed: 3.4 + songEnergy * 3.4 });
        }
      } else {
        beatImpulse *= 0.91;
      }

      smoothLow += (low - smoothLow) * 0.16;
      smoothMid += (mid - smoothMid) * 0.18;
      smoothHigh += (high - smoothHigh) * 0.22;

      const tempoFactor = songBpm / 114;
      phase += playing ? (0.02 + smoothMid * 0.052 + beatImpulse * 0.028) * tempoFactor : 0.003;

      // 1. Watery ripple distortion on poster
      if (rippleMapRef?.current) {
        const targetRipple = playing ? (beatImpulse * 16 + smoothLow * 10) * songEnergy : 0;
        smoothRipple += (targetRipple - smoothRipple) * 0.14;
        rippleMapRef.current.setAttribute("scale", smoothRipple.toFixed(2));
      }
      if (rippleTurbRef?.current && playing) {
        const fx = 0.011 + Math.sin(phase * 0.4) * 0.003;
        const fy = 0.02 + Math.cos(phase * 0.35) * 0.004;
        rippleTurbRef.current.setAttribute("baseFrequency", `${fx.toFixed(4)} ${fy.toFixed(4)}`);
      }

      // 2. Film-Burn / Solar Flare overlay on beat drops
      if (burnRef?.current) {
        const targetBurn = playing ? Math.min(0.68, (beatImpulse * 0.45 + smoothLow * 0.28) * songEnergy) : 0;
        smoothBurn += (targetBurn - smoothBurn) * 0.12;
        burnRef.current.style.opacity = smoothBurn.toFixed(3);
        const burnScale = 1 + smoothBurn * 0.15;
        burnRef.current.style.transform = `scale(${burnScale.toFixed(3)})`;
      }

      // 3. BPM-locked 3D Fold + Motion Poster Shake
      if (posterRef?.current) {
        const slowDriftX = Math.sin(beatFloat * Math.PI * 0.25) * (playing ? 7.5 : 3.5);
        const slowDriftY = Math.cos(beatFloat * Math.PI * 0.5) * (playing ? 5.0 : 2.5);
        const beatBounce = playing ? (smoothLow * 6.0 + beatImpulse * 4.5) * (0.65 + songEnergy * 0.4) : 0;

        const targetX = slowDriftX + (playing ? Math.sin(beatFloat * Math.PI * 0.5) * beatBounce : 0);
        const targetY = slowDriftY + (playing ? Math.cos(beatFloat * Math.PI) * (beatBounce * 0.85) : 0);
        const targetScale = playing
          ? 1.06 + smoothLow * 0.03 + beatImpulse * 0.016
          : 1.045 + Math.sin(now * 0.0008) * 0.005;

        const targetFoldX = playing ? Math.sin(beatFloat * Math.PI * 0.25) * (2.2 * songEnergy) : 0;
        const targetFoldY = playing ? Math.cos(beatFloat * Math.PI * 0.5) * (2.6 * songEnergy) : 0;

        smoothPosterX += (targetX - smoothPosterX) * 0.085;
        smoothPosterY += (targetY - smoothPosterY) * 0.085;
        smoothPosterScale += (targetScale - smoothPosterScale) * 0.08;
        smoothFoldX += (targetFoldX - smoothFoldX) * 0.08;
        smoothFoldY += (targetFoldY - smoothFoldY) * 0.08;

        posterRef.current.style.transform = `perspective(1200px) rotateX(${smoothFoldX.toFixed(2)}deg) rotateY(${smoothFoldY.toFixed(2)}deg) translate3d(${smoothPosterX.toFixed(2)}px, ${smoothPosterY.toFixed(2)}px, 0) scale(${smoothPosterScale.toFixed(4)})`;
      }

      const baseY = h - (w < 640 ? 132 : 126);

      // Sub-bass atmospheric bloom
      if (smoothLow > 0.02) {
        const radius = Math.max(w, h) * (0.26 + smoothLow * 0.24 + beatImpulse * 0.1);
        const grad = ctx.createRadialGradient(w * 0.5, baseY, 8, w * 0.5, baseY, radius);
        grad.addColorStop(0, hexToRgba(primary, (0.18 + smoothLow * 0.26) * mixLevel));
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Beat-triggered expanding shockwave rings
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
        ctx.ellipse(w * 0.5, baseY, sw.r * 2.3, sw.r * 0.48, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(primary, sw.alpha * mixLevel);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // Aurora-filled primary wave + 3 harmonic silk ribbons
      drawSilkWave(w, baseY, (10 + smoothLow * 44 + beatImpulse * 14) * mixLevel, 1.4, 1.0, primary, 0.85 + smoothLow * 0.15, 2.8, true);
      drawSilkWave(w, baseY, (7 + smoothMid * 32) * mixLevel, 2.6, -1.35, secondary, 0.72 + smoothMid * 0.28, 2.0);
      drawSilkWave(w, baseY, (5 + smoothHigh * 26) * mixLevel, 4.4, 1.9, "#ffffff", 0.62 + smoothHigh * 0.38, 1.4);
      drawSilkWave(w, baseY - 6, (5 + smoothLow * 18) * mixLevel, 0.9, 0.65, primary, 0.4 + beatImpulse * 0.35, 1.1);

      // 100 Organic swaying particles
      const speedMult = playing ? (0.65 + smoothMid * 2.7 + beatImpulse * 5.8) * tempoFactor : 0.16;
      particles.forEach((p, idx) => {
        p.y -= p.baseSpeed * speedMult;
        const sway = Math.sin(phase * 0.9 + p.swayOffset) * p.swayAmp * (1 + smoothHigh * 2.5);
        p.x += sway;
        if (p.y < -0.05) p.y = 1.04;
        if (p.x < 0) p.x += 1;
        if (p.x > 1) p.x -= 1;

        const px = p.x * w;
        const py = p.y * h;
        const twinkle = 0.55 + 0.45 * Math.sin(phase * 1.4 + p.twinkleOffset);
        const radius = p.r * (0.88 + smoothHigh * 0.75 + beatImpulse * 0.65);
        const pColor = idx % 3 === 0 ? "#ffffff" : idx % 2 === 0 ? secondary : primary;
        const layerAlpha = p.layer === 0 ? 0.22 : p.layer === 1 ? 0.64 : 0.92;
        const finalAlpha = layerAlpha * (playing ? 0.55 + smoothHigh * 0.35 + beatImpulse * 0.2 : 0.28) * twinkle;

        ctx.save();
        if (p.layer === 2 && playing) {
          const tailLen = 9 + beatImpulse * 18 + smoothHigh * 12;
          const tailGrad = ctx.createLinearGradient(px, py, px - sway * 620, py + tailLen);
          tailGrad.addColorStop(0, hexToRgba(pColor, finalAlpha * 0.88));
          tailGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = Math.max(1, radius * 0.95);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - sway * 620, py + tailLen);
          ctx.stroke();
        }

        if (p.layer === 0) {
          const orbGrad = ctx.createRadialGradient(px, py, 0, px, py, radius * 2.2);
          orbGrad.addColorStop(0, hexToRgba(pColor, finalAlpha));
          orbGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(px, py, radius * 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.shadowColor = hexToRgba(pColor, 0.85);
          ctx.shadowBlur = 11;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(pColor, finalAlpha);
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
  }, [analyserRef, posterRef, burnRef, rippleMapRef, rippleTurbRef]);

  return <canvas ref={canvasRef} className="audio-visualizer" aria-hidden="true" />;
}
