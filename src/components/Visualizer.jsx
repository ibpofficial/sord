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
  rippleMapRef,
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
    let smoothPosterScale = 1.05;
    let smoothPosterX = 0;
    let smoothPosterY = 0;
    let smoothRipple = 0;
    let mixLevel = 0;
    let continuousTime = stateRef.current.currentTime || 0;
    let lastFrameTime = performance.now();
    let rafId = null;

    const particles = Array.from({ length: 96 }, (_, i) => {
      const layer = i % 3;
      return {
        x: (i * 0.0173 + 0.02) % 1,
        y: (i * 0.0391 + 0.08) % 1,
        swayAmp: 0.0003 + (i % 5) * 0.00012,
        swayOffset: i * 0.65,
        baseSpeed: layer === 0 ? 0.0002 : layer === 1 ? 0.00046 : 0.00078,
        r: layer === 0 ? 4.2 + (i % 4) * 1.8 : layer === 1 ? 1.8 + (i % 3) * 0.7 : 1.0 + (i % 2) * 0.55,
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
      const steps = 104;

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
        if (rippleMapRef?.current) rippleMapRef.current.setAttribute("scale", "0");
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

        low = Math.min(1, (0.18 + 0.78 * kickCurve) * songEnergy * phraseMod);
        mid = Math.min(1, (0.16 + 0.55 * snareCurve + 0.2 * Math.sin(beatFloat * Math.PI)) * songEnergy);
        high = Math.min(1, (0.14 + 0.52 * Math.abs(Math.sin(beatFloat * Math.PI * 2))) * songEnergy);
      }

      const onset = Math.max(0, low - prevLow);
      prevLow = low;

      if (playing && (onset > 0.05 || beatIndex !== lastBeatIndex)) {
        lastBeatIndex = beatIndex;
        beatImpulse = Math.min(1, Math.max(beatImpulse, 0.45 + songEnergy * 0.55));
        if (beatIndex % 2 === 0) {
          shockwaves.push({ r: 14, alpha: 0.42 * songEnergy, speed: 3.2 + songEnergy * 3.2 });
        }
      } else {
        beatImpulse *= 0.91;
      }

      smoothLow += (low - smoothLow) * 0.16;
      smoothMid += (mid - smoothMid) * 0.18;
      smoothHigh += (high - smoothHigh) * 0.22;

      const tempoFactor = songBpm / 114;
      phase += playing ? (0.02 + smoothMid * 0.052 + beatImpulse * 0.028) * tempoFactor : 0.003;

      // Watery bass ripple distortion + smooth damped-spring shake on poster
      if (rippleMapRef?.current) {
        const targetRipple = playing ? (beatImpulse * 14 + smoothLow * 8) * songEnergy : 0;
        smoothRipple += (targetRipple - smoothRipple) * 0.14;
        rippleMapRef.current.setAttribute("scale", smoothRipple.toFixed(2));
      }

      if (posterRef?.current) {
        // BPM-locked motion poster: rhythmic sway, Ken Burns breathing, and beat pulse zoom
        const slowDriftX = Math.sin(beatFloat * Math.PI * 0.25) * (playing ? 7.5 : 3.5);
        const slowDriftY = Math.cos(beatFloat * Math.PI * 0.5) * (playing ? 5.0 : 2.5);
        const beatBounce = playing ? (smoothLow * 6.0 + beatImpulse * 4.5) * (0.65 + songEnergy * 0.4) : 0;

        const targetX = slowDriftX + (playing ? Math.sin(beatFloat * Math.PI * 0.5) * beatBounce : 0);
        const targetY = slowDriftY + (playing ? Math.cos(beatFloat * Math.PI) * (beatBounce * 0.85) : 0);
        const targetScale = playing
          ? 1.055 + smoothLow * 0.028 + beatImpulse * 0.015
          : 1.045 + Math.sin(now * 0.0008) * 0.005;

        smoothPosterX += (targetX - smoothPosterX) * 0.085;
        smoothPosterY += (targetY - smoothPosterY) * 0.085;
        smoothPosterScale += (targetScale - smoothPosterScale) * 0.08;

        posterRef.current.style.transform = `translate3d(${smoothPosterX.toFixed(2)}px, ${smoothPosterY.toFixed(2)}px, 0) scale(${smoothPosterScale.toFixed(4)})`;
      }

      const baseY = h - (w < 640 ? 132 : 126);

      // 1. Sub-bass atmospheric bloom & midrange vertical light-curtain glow
      if (smoothLow > 0.02) {
        const radius = Math.max(w, h) * (0.24 + smoothLow * 0.22 + beatImpulse * 0.08);
        const grad = ctx.createRadialGradient(w * 0.5, baseY, 8, w * 0.5, baseY, radius);
        grad.addColorStop(0, hexToRgba(primary, (0.16 + smoothLow * 0.24) * mixLevel));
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
        ctx.strokeStyle = hexToRgba(primary, sw.alpha * mixLevel);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Four layered silk harmonic waves
      drawSilkWave(w, baseY, (8 + smoothLow * 40 + beatImpulse * 12) * mixLevel, 1.4, 1.0, primary, 0.78 + smoothLow * 0.22, 2.6);
      drawSilkWave(w, baseY, (6 + smoothMid * 30) * mixLevel, 2.6, -1.35, secondary, 0.68 + smoothMid * 0.28, 1.9);
      drawSilkWave(w, baseY, (4 + smoothHigh * 24) * mixLevel, 4.4, 1.9, "#ffffff", 0.58 + smoothHigh * 0.38, 1.3);
      drawSilkWave(w, baseY - 6, (4 + smoothLow * 16) * mixLevel, 0.9, 0.65, primary, 0.35 + beatImpulse * 0.3, 1.0);

      // 4. 96 Organic swaying particles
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
        const layerAlpha = p.layer === 0 ? 0.22 : p.layer === 1 ? 0.62 : 0.9;
        const finalAlpha = layerAlpha * (playing ? 0.55 + smoothHigh * 0.35 + beatImpulse * 0.2 : 0.28) * twinkle;

        ctx.save();
        if (p.layer === 2 && playing) {
          const tailLen = 8 + beatImpulse * 16 + smoothHigh * 12;
          const tailGrad = ctx.createLinearGradient(px, py, px - sway * 600, py + tailLen);
          tailGrad.addColorStop(0, hexToRgba(pColor, finalAlpha * 0.85));
          tailGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = Math.max(1, radius * 0.9);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - sway * 600, py + tailLen);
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
          ctx.shadowColor = hexToRgba(pColor, 0.8);
          ctx.shadowBlur = 10;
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
  }, [analyserRef, posterRef, rippleMapRef]);

  return <canvas ref={canvasRef} className="audio-visualizer" aria-hidden="true" />;
}
