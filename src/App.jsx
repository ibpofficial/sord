import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PLAYLISTS, extractYouTubeId } from "./data/playlists.js";
import Visualizer from "./components/Visualizer.jsx";

const DEFAULT_EQ = {
  preset: "Default",
  bands: [0, 0, 0, 0, 0, 0], // 60Hz, 170Hz, 400Hz, 1kHz, 3kHz, 10kHz
  bassBoost: 0,
  reverb: 0,
  preamp: 0
};

const EQ_BAND_LABELS = ["60 Hz", "170 Hz", "400 Hz", "1 kHz", "3 kHz", "10 kHz"];
const EQ_FREQS = [60, 170, 400, 1000, 3000, 10000];

const EQ_PRESETS = {
  Default: { bands: [0, 0, 0, 0, 0, 0], bassBoost: 0, reverb: 0, preamp: 0 },
  "Bollywood Bass": { bands: [6, 5, 1, 0, 2, 4], bassBoost: 6, reverb: 15, preamp: 1 },
  "Cinema Hall": { bands: [4, 2, -1, 1, 3, 5], bassBoost: 3, reverb: 45, preamp: 0 },
  "Vocal Clarity": { bands: [-2, -1, 1, 4, 5, 3], bassBoost: 0, reverb: 10, preamp: 1 },
  "Late Night": { bands: [3, 2, 0, -1, 1, 2], bassBoost: 2, reverb: 20, preamp: -2 }
};
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function shuffleTracks(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function extractPaletteFromImage(imgEl, fallbackHex) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(imgEl, 0, 0, 24, 24);
    const data = ctx.getImageData(0, 0, 24, 24).data;

    let bestSat = -1;
    let bestRgb = [229, 169, 60];
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const l = (max + min) / 510;
      const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1) || 1);

      if (l > 0.25 && l < 0.85 && sat > bestSat) {
        bestSat = sat;
        bestRgb = [r, g, b];
      }
      if (l > 0.35) {
        sumR += r;
        sumG += g;
        sumB += b;
        count += 1;
      }
    }

    const primary = rgbToHex(bestRgb[0], bestRgb[1], bestRgb[2]);
    // Boost title color toward luminous tint of the poster
    const avgR = count ? sumR / count : 244;
    const avgG = count ? sumG / count : 241;
    const avgB = count ? sumB / count : 234;
    const titleColor = rgbToHex(
      Math.min(255, avgR * 0.35 + 255 * 0.65),
      Math.min(255, avgG * 0.35 + 250 * 0.65),
      Math.min(255, avgB * 0.35 + 240 * 0.65)
    );
    const secondary = rgbToHex(
      Math.min(255, bestRgb[0] * 0.6 + 100),
      Math.min(255, bestRgb[1] * 0.6 + 100),
      Math.min(255, bestRgb[2] * 0.6 + 100)
    );

    return { primary, secondary, titleColor };
  } catch {
    return {
      primary: fallbackHex || "#e5a93c",
      secondary: "#f4f1ea",
      titleColor: "#f7f3eb"
    };
  }
}

export default function App() {
  const [activePlaylist, setActivePlaylist] = useState(PLAYLISTS[0] || null);
  const [queue, setQueue] = useState(() =>
    PLAYLISTS[0] ? shuffleTracks(PLAYLISTS[0].tracks) : []
  );
  const [queueIndex, setQueueIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffleOn, setShuffleOn] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isEqOpen, setIsEqOpen] = useState(false);
  const [eq, setEq] = useState(DEFAULT_EQ);
  const [status, setStatus] = useState({ message: "", isError: false, externalUrl: "" });
  const [posterFallback, setPosterFallback] = useState(false);
  const [isPosterSwitching, setIsPosterSwitching] = useState(false);
  const [detectedPoster, setDetectedPoster] = useState("");
  const [resolvedYtId, setResolvedYtId] = useState(null);
  const [playlistPosters, setPlaylistPosters] = useState({});
  const [palette, setPalette] = useState({
    primary: "#e5a93c",
    secondary: "#f4f1ea",
    titleColor: "#f7f3eb"
  });

  const posterRef = useRef(null);
  const rippleMapRef = useRef(null);
  const ytCacheRef = useRef({});
  const ytHostRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytCreatingRef = useRef(false);
  const ytReadyRef = useRef(false);
  const pendingPlayRef = useRef(false);
  const pendingVideoIdRef = useRef(null);
  const ytTimerRef = useRef(null);
  const handleNextRef = useRef(null);
  const currentTrackRef = useRef(null);

  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const eqNodesRef = useRef({
    preamp: null,
    bands: [],
    bassBoost: null,
    reverbGain: null
  });

  const currentTrack = queue[queueIndex] || null;
  currentTrackRef.current = currentTrack;
  const staticYouTubeId = useMemo(
    () => (currentTrack ? extractYouTubeId(currentTrack.youtubeUrl) : null),
    [currentTrack]
  );
  const currentYouTubeId = staticYouTubeId || resolvedYtId;
  pendingVideoIdRef.current = currentYouTubeId;

  // Automatically resolve full-length YouTube videoId for tracks without a hardcoded youtubeUrl
  useEffect(() => {
    if (!currentTrack) {
      setResolvedYtId(null);
      return undefined;
    }
    if (staticYouTubeId) {
      setResolvedYtId(null);
      return undefined;
    }
    const cached = ytCacheRef.current[currentTrack.id];
    if (cached) {
      setResolvedYtId(cached);
      return undefined;
    }

    let cancelled = false;
    setResolvedYtId(null);
    const term = currentTrack.artist ? `${currentTrack.title} ${currentTrack.artist}` : currentTrack.title;

    fetch(`/.netlify/functions/yt-search?q=${encodeURIComponent(term)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.videoId) {
          ytCacheRef.current[currentTrack.id] = data.videoId;
          setResolvedYtId(data.videoId);
        }
      })
      .catch(() => {
        // Fallback handled in playback effect
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack, staticYouTubeId]);

  // Automatically fetch a cover poster for each playlist
  useEffect(() => {
    let cancelled = false;
    PLAYLISTS.forEach(async (pl) => {
      const first = pl.tracks?.[0];
      if (!first) return;
      const ytId = extractYouTubeId(first.youtubeUrl);
      if (ytId) {
        if (!cancelled) {
          setPlaylistPosters((prev) => ({ ...prev, [pl.id]: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` }));
        }
        return;
      }
      try {
        const res = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(first.title)}&media=music&entity=song&limit=1`
        );
        if (!res.ok) return;
        const data = await res.json();
        const art = data?.results?.[0]?.artworkUrl100;
        if (art && !cancelled) {
          setPlaylistPosters((prev) => ({ ...prev, [pl.id]: art.replace(/100x100bb\.\w+$/, "300x300bb.jpg") }));
        }
      } catch {
        // Keep playlist default poster
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activePoster = useMemo(() => {
    if (!activePlaylist) return "/posters/noir.svg";
    if (posterFallback || !currentTrack) return activePlaylist.poster;
    if (currentTrack.posterUrl) return currentTrack.posterUrl;
    if (detectedPoster) return detectedPoster;
    return activePlaylist.poster;
  }, [activePlaylist, currentTrack, detectedPoster, posterFallback]);

  // Automatically detect high-res / 4K artwork for the current song when no manual posterUrl is set
  useEffect(() => {
    if (!currentTrack || currentTrack.posterUrl) {
      setDetectedPoster("");
      return undefined;
    }

    let cancelled = false;
    setDetectedPoster("");

    function probeImageWidth(url) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img.naturalWidth >= 1000 ? url : "");
        img.onerror = () => resolve("");
        img.src = url;
      });
    }

    async function findBestWallpaper() {
      // 1. Try YouTube maxresdefault (1280x720 widescreen)
      if (currentYouTubeId) {
        const ytMax = `https://i.ytimg.com/vi/${currentYouTubeId}/maxresdefault.jpg`;
        const validYt = await probeImageWidth(ytMax);
        if (!cancelled && validYt) {
          setDetectedPoster(validYt);
          return;
        }
      }

      // 2. Try iTunes 3000x3000 (4K-class) soundtrack artwork by song title
      try {
        const query = encodeURIComponent(currentTrack.title);
        const res = await fetch(`https://itunes.apple.com/search?term=${query}&media=music&entity=song&limit=1`);
        if (res.ok) {
          const data = await res.json();
          const art = data?.results?.[0]?.artworkUrl100;
          if (art && !cancelled) {
            const ultraHd = art.replace(/100x100bb\.\w+$/, "3000x3000bb.jpg");
            setDetectedPoster(ultraHd);
            return;
          }
        }
      } catch {
        // Ignore network/CORS lookup errors and keep playlist fallback poster
      }
    }

    findBestWallpaper();
    return () => {
      cancelled = true;
    };
  }, [currentTrack, currentYouTubeId]);

  const stopYtPolling = useCallback(() => {
    if (ytTimerRef.current) {
      window.clearInterval(ytTimerRef.current);
      ytTimerRef.current = null;
    }
  }, []);

  const startYtPolling = useCallback(() => {
    stopYtPolling();
    ytTimerRef.current = window.setInterval(() => {
      const player = ytPlayerRef.current;
      if (!player || typeof player.getCurrentTime !== "function") return;
      const cur = player.getCurrentTime();
      const dur = player.getDuration();
      if (Number.isFinite(cur)) setCurrentTime(cur);
      if (Number.isFinite(dur) && dur > 0) setDuration(dur);
    }, 250);
  }, [stopYtPolling]);

  const fadeOutCurrentAudio = useCallback(() => {
    return new Promise((resolve) => {
      const audio = audioRef.current;
      const yt = ytPlayerRef.current;
      const hasHtmlAudio = audio && !audio.paused && audio.src;
      const hasYt = yt && ytReadyRef.current && isPlaying;

      if (!hasHtmlAudio && !hasYt) {
        resolve();
        return;
      }

      const steps = 10;
      const stepMs = 30;
      let count = 0;
      const startVol = mutedRef.current ? 0 : volumeRef.current;

      const timer = window.setInterval(() => {
        count += 1;
        const factor = Math.max(0, 1 - count / steps);
        const v = startVol * factor;
        if (hasHtmlAudio) audio.volume = v;
        if (hasYt && typeof yt.setVolume === "function") yt.setVolume(Math.round(v * 100));

        if (count >= steps) {
          window.clearInterval(timer);
          if (hasHtmlAudio) audio.volume = startVol;
          if (hasYt && typeof yt.setVolume === "function") yt.setVolume(Math.round(startVol * 100));
          resolve();
        }
      }, stepMs);
    });
  }, [isPlaying]);

  const fadeInAudio = useCallback(() => {
    const targetVol = mutedRef.current ? 0 : volumeRef.current;
    if (targetVol <= 0) return;

    const audio = audioRef.current;
    const yt = ytPlayerRef.current;
    const steps = 12;
    const stepMs = 34;
    let count = 0;

    if (audio && audio.src) audio.volume = 0;
    if (yt && ytReadyRef.current && typeof yt.setVolume === "function") yt.setVolume(0);

    const timer = window.setInterval(() => {
      count += 1;
      const v = targetVol * Math.min(1, count / steps);
      if (audio && audio.src) audio.volume = v;
      if (yt && ytReadyRef.current && typeof yt.setVolume === "function") yt.setVolume(Math.round(v * 100));
      if (count >= steps) window.clearInterval(timer);
    }, stepMs);
  }, []);

  const handleNext = useCallback(async () => {
    if (!activePlaylist || queue.length === 0) return;
    setIsPosterSwitching(true);
    await fadeOutCurrentAudio();
    setPosterFallback(false);
    setCurrentTime(0);
    setDuration(0);
    setStatus({ message: "", isError: false, externalUrl: "" });

    if (queueIndex + 1 >= queue.length) {
      const nextList = shuffleOn
        ? shuffleTracks(activePlaylist.tracks)
        : activePlaylist.tracks.slice();
      setQueue(nextList);
      setQueueIndex(0);
    } else {
      setQueueIndex((prev) => prev + 1);
    }
    pendingPlayRef.current = true;
    window.setTimeout(() => setIsPosterSwitching(false), 320);
  }, [activePlaylist, queue.length, queueIndex, shuffleOn, fadeOutCurrentAudio]);

  useEffect(() => {
    handleNextRef.current = handleNext;
  }, [handleNext]);

  const handlePrevious = useCallback(async () => {
    if (!activePlaylist || queue.length === 0) return;
    if (currentTime > 3) {
      setCurrentTime(0);
      if (currentYouTubeId && ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.seekTo(0, true);
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      return;
    }
    setIsPosterSwitching(true);
    await fadeOutCurrentAudio();
    setPosterFallback(false);
    setCurrentTime(0);
    setDuration(0);
    setStatus({ message: "", isError: false, externalUrl: "" });
    setQueueIndex((prev) => (prev - 1 + queue.length) % queue.length);
    pendingPlayRef.current = true;
    window.setTimeout(() => setIsPosterSwitching(false), 320);
  }, [activePlaylist, queue.length, currentTime, currentYouTubeId, fadeOutCurrentAudio]);

  const handleToggleShuffle = useCallback(() => {
    if (!activePlaylist) return;
    setShuffleOn((prev) => {
      const next = !prev;
      const cur = queue[queueIndex];
      if (next) {
        const rest = shuffleTracks(activePlaylist.tracks.filter((t) => !cur || t.id !== cur.id));
        setQueue(cur ? [cur, ...rest] : rest);
        setQueueIndex(0);
      } else {
        const ordered = activePlaylist.tracks.slice();
        const idx = cur ? ordered.findIndex((t) => t.id === cur.id) : 0;
        setQueue(ordered);
        setQueueIndex(idx >= 0 ? idx : 0);
      }
      return next;
    });
  }, [activePlaylist, queue, queueIndex]);

  const playItunesAudio = useCallback(async (track, autoPlay = true) => {
    if (!track || !audioRef.current) return false;
    try {
      const term = track.artist ? `${track.title} ${track.artist}` : track.title;
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=1`
      );
      if (!res.ok) return false;
      const data = await res.json();
      const item = data?.results?.[0];
      const previewUrl = item?.previewUrl;
      if (!previewUrl) return false;

      if (item?.artworkUrl100 && !track.posterUrl) {
        setDetectedPoster(item.artworkUrl100.replace(/100x100bb\.\w+$/, "3000x3000bb.jpg"));
      }

      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          const src = ctx.createMediaElementSource(audioRef.current);

          const preampNode = ctx.createGain();
          preampNode.gain.value = Math.pow(10, eq.preamp / 20);

          const bandNodes = EQ_FREQS.map((freq, idx) => {
            const filter = ctx.createBiquadFilter();
            filter.type = idx === 0 ? "lowshelf" : idx === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
            filter.frequency.value = freq;
            filter.Q.value = 1.1;
            filter.gain.value = eq.bands[idx];
            return filter;
          });

          const bassNode = ctx.createBiquadFilter();
          bassNode.type = "lowshelf";
          bassNode.frequency.value = 95;
          bassNode.gain.value = eq.bassBoost;

          const delayNode = ctx.createDelay(0.5);
          delayNode.delayTime.value = 0.22;
          const reverbGain = ctx.createGain();
          reverbGain.gain.value = (eq.reverb / 100) * 0.35;

          src.connect(preampNode);
          let chain = preampNode;
          bandNodes.forEach((node) => {
            chain.connect(node);
            chain = node;
          });
          chain.connect(bassNode);
          bassNode.connect(analyser);
          bassNode.connect(delayNode);
          delayNode.connect(reverbGain);
          reverbGain.connect(analyser);
          analyser.connect(ctx.destination);

          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          eqNodesRef.current = {
            preamp: preampNode,
            bands: bandNodes,
            bassBoost: bassNode,
            reverbGain
          };
        }
      }
      if (audioCtxRef.current?.state === "suspended") {
        await audioCtxRef.current.resume();
      }

      audioRef.current.src = previewUrl;
      audioRef.current.volume = mutedRef.current ? 0 : volumeRef.current;
      audioRef.current.muted = mutedRef.current;
      audioRef.current.load();

      if (autoPlay) {
        await audioRef.current.play();
        fadeInAudio();
        setIsPlaying(true);
        setStatus({ message: "", isError: false, externalUrl: "" });
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const volumeRef = useRef(volume);
  const mutedRef = useRef(isMuted);
  const fallbackRef = useRef(playItunesAudio);
  volumeRef.current = volume;
  mutedRef.current = isMuted;
  fallbackRef.current = playItunesAudio;

  // Manage playback for both YouTube-linked tracks and iTunes-resolved tracks
  useEffect(() => {
    if (!currentTrack) return undefined;

    if (!currentYouTubeId) {
      // Pause YouTube player if switching while resolving
      if (ytPlayerRef.current && ytReadyRef.current && typeof ytPlayerRef.current.pauseVideo === "function") {
        ytPlayerRef.current.pauseVideo();
        stopYtPolling();
      }
      return undefined;
    }

    if (window.location.protocol === "file:") {
      setStatus({
        message: "YouTube playback requires http://localhost. Start the dev server to play.",
        isError: true,
        externalUrl: currentTrackRef.current?.youtubeUrl || ""
      });
      return undefined;
    }

    // Stop any fallback <audio> when switching to a new track
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
    }

    if (ytPlayerRef.current && ytReadyRef.current) {
      if (pendingPlayRef.current) {
        ytPlayerRef.current.loadVideoById(currentYouTubeId);
      } else {
        ytPlayerRef.current.cueVideoById(currentYouTubeId);
      }
      return undefined;
    }

    function createPlayer() {
      if (ytCreatingRef.current || ytPlayerRef.current || !window.YT || !window.YT.Player || !ytHostRef.current) {
        return;
      }
      ytCreatingRef.current = true;
      const initialId = pendingVideoIdRef.current || currentYouTubeId;

      ytPlayerRef.current = new window.YT.Player(ytHostRef.current, {
        height: "240",
        width: "320",
        videoId: initialId,
        playerVars: {
          autoplay: pendingPlayRef.current ? 1 : 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          playsinline: 1,
          modestbranding: 1,
          rel: 0,
          origin: window.location.origin
        },
        events: {
          onReady: (e) => {
            ytCreatingRef.current = false;
            ytReadyRef.current = true;
            e.target.setVolume(Math.round(volumeRef.current * 100));
            if (mutedRef.current) e.target.mute();
            const dur = e.target.getDuration();
            if (Number.isFinite(dur) && dur > 0) setDuration(dur);

            const targetId = pendingVideoIdRef.current;
            if (targetId && targetId !== initialId) {
              if (pendingPlayRef.current) e.target.loadVideoById(targetId);
              else e.target.cueVideoById(targetId);
            } else if (pendingPlayRef.current) {
              e.target.playVideo();
            }
          },
          onStateChange: (e) => {
            if (e.data === window.YT.PlayerState.PLAYING) {
              fadeInAudio();
              setIsPlaying(true);
              setStatus({ message: "", isError: false, externalUrl: "" });
              startYtPolling();
            } else if (e.data === window.YT.PlayerState.PAUSED) {
              setIsPlaying(false);
              stopYtPolling();
            } else if (e.data === window.YT.PlayerState.ENDED) {
              setIsPlaying(false);
              stopYtPolling();
              if (handleNextRef.current) handleNextRef.current();
            }
          },
          onError: async (e) => {
            setIsPlaying(false);
            stopYtPolling();
            const blocked = e.data === 101 || e.data === 150;
            const track = currentTrackRef.current;
            if (blocked && track && fallbackRef.current) {
              const ok = await fallbackRef.current(track);
              if (ok) return;
            }
            setStatus({
              message: blocked
                ? "The video owner disabled playback on external websites."
                : "This YouTube video could not be played here.",
              isError: true,
              externalUrl: track?.youtubeUrl || ""
            });
          }
        }
      });
    }

    if (window.YT && window.YT.Player) {
      createPlayer();
    } else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === "function") prev();
        createPlayer();
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.head.appendChild(script);
      }
    }

    return undefined;
  }, [currentTrack, currentYouTubeId, startYtPolling, stopYtPolling]);

  useEffect(() => {
    if (!currentTrack || currentYouTubeId || !currentTrack.audioUrl) return undefined;
    const audio = audioRef.current;
    if (!audio) return undefined;

    audio.src = currentTrack.audioUrl;
    audio.load();
    if (pendingPlayRef.current) {
      audio.play().catch(() => setIsPlaying(false));
    }
    return undefined;
  }, [currentTrack, currentYouTubeId]);

  const togglePlayPause = useCallback(async () => {
    if (!currentTrack) return;

    if (currentYouTubeId) {
      if (audioRef.current && audioRef.current.src) {
        if (isPlaying) {
          audioRef.current.pause();
          setIsPlaying(false);
        } else {
          await audioRef.current.play();
          setIsPlaying(true);
        }
        return;
      }
      if (isPlaying && ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.pauseVideo();
        pendingPlayRef.current = false;
      } else {
        pendingPlayRef.current = true;
        setStatus({ message: `Cueing ${currentTrack.title}...`, isError: false, externalUrl: "" });
        if (ytPlayerRef.current && ytReadyRef.current) {
          ytPlayerRef.current.playVideo();
        }
      }
      return;
    }

    // Track without hardcoded youtubeUrl: play via iTunes Search audio + Web Audio AnalyserNode
    if (audioRef.current && audioRef.current.src) {
      if (audioCtxRef.current?.state === "suspended") {
        await audioCtxRef.current.resume();
      }
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        await audioRef.current.play();
        setIsPlaying(true);
      }
    } else {
      pendingPlayRef.current = true;
      setStatus({ message: `Cueing ${currentTrack.title}...`, isError: false, externalUrl: "" });
      const ok = await playItunesAudio(currentTrack, true);
      if (!ok) {
        setIsPlaying(false);
        setStatus({
          message: "Could not load audio.",
          isError: true,
          externalUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(currentTrack.title)}`
        });
      }
    }
  }, [currentTrack, currentYouTubeId, isPlaying, playItunesAudio]);

  // Sync EQ state to live Web Audio DSP nodes
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const nodes = eqNodesRef.current;
    if (!ctx || !nodes.preamp) return;
    const now = ctx.currentTime;
    nodes.preamp.gain.setTargetAtTime(Math.pow(10, eq.preamp / 20), now, 0.02);
    nodes.bands.forEach((node, idx) => {
      node.gain.setTargetAtTime(eq.bands[idx] || 0, now, 0.02);
    });
    if (nodes.bassBoost) {
      nodes.bassBoost.gain.setTargetAtTime(eq.bassBoost, now, 0.02);
    }
    if (nodes.reverbGain) {
      nodes.reverbGain.gain.setTargetAtTime((eq.reverb / 100) * 0.35, now, 0.02);
    }
  }, [eq]);

  const handleEqBandChange = (index, val) => {
    const num = parseFloat(val);
    setEq((prev) => {
      const nextBands = prev.bands.slice();
      nextBands[index] = num;
      return { ...prev, preset: "Custom", bands: nextBands };
    });
  };

  const handleApplyPreset = (name) => {
    const p = EQ_PRESETS[name];
    if (!p) return;
    setEq({
      preset: name,
      bands: p.bands.slice(),
      bassBoost: p.bassBoost,
      reverb: p.reverb,
      preamp: p.preamp
    });
  };

  const handleResetEq = () => {
    setEq({
      preset: "Default",
      bands: DEFAULT_EQ.bands.slice(),
      bassBoost: 0,
      reverb: 0,
      preamp: 0
    });
  };

  const handleSeek = (e) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (currentYouTubeId && ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.seekTo(val, true);
    } else if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (val > 0 && isMuted) setIsMuted(false);
    if (ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.setVolume(Math.round(val * 100));
      if (val > 0) ytPlayerRef.current.unMute();
    }
    if (audioRef.current) {
      audioRef.current.volume = val;
      if (val > 0) audioRef.current.muted = false;
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (ytPlayerRef.current && ytReadyRef.current) {
      if (nextMuted) ytPlayerRef.current.mute();
      else ytPlayerRef.current.unMute();
    }
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
  };

  const handleSelectPlaylist = async (pl) => {
    setIsDrawerOpen(false);
    setIsPosterSwitching(true);
    await fadeOutCurrentAudio();
    setActivePlaylist(pl);
    setPosterFallback(false);
    setQueue(shuffleTracks(pl.tracks));
    setQueueIndex(0);
    setCurrentTime(0);
    setDuration(0);
    pendingPlayRef.current = true;
    window.setTimeout(() => setIsPosterSwitching(false), 320);
  };

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") {
        if (isDrawerOpen) {
          e.preventDefault();
          setIsDrawerOpen(false);
          return;
        }
        if (isEqOpen) {
          e.preventDefault();
          setIsEqOpen(false);
          return;
        }
      }
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space" && tag !== "BUTTON") {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrevious();
      } else if (e.key.toLowerCase() === "p") {
        e.preventDefault();
        setIsDrawerOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDrawerOpen, isEqOpen, togglePlayPause, handleNext, handlePrevious]);

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <>
      <a className="skip-link" href="#now-playing">
        Skip to player
      </a>

      {/* SVG Watery Bass-Ripple Filter */}
      <svg className="sr-only" aria-hidden="true">
        <defs>
          <filter id="water-ripple">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.022"
              numOctaves="2"
              seed="3"
              result="noise"
            />
            <feDisplacementMap
              ref={rippleMapRef}
              in="SourceGraphic"
              in2="noise"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Full-screen clear poster with zero dark overlays */}
      <div className="poster-stage" aria-hidden="true">
        <img
          ref={posterRef}
          className={`poster-image ${isPosterSwitching ? "is-switching" : ""}`}
          style={{ filter: "url(#water-ripple)" }}
          src={activePoster}
          alt=""
          width="1600"
          height="900"
          fetchpriority="high"
          onLoad={(e) => {
            const extracted = extractPaletteFromImage(
              e.currentTarget,
              activePlaylist?.accentHex || "#e5a93c"
            );
            setPalette(extracted);
          }}
          onError={() => setPosterFallback(true)}
        />
      </div>

      {/* Audio-reactive layered cinema waves + bass shake + watery ripple */}
      <Visualizer
        isPlaying={isPlaying}
        primaryColor={palette.primary}
        secondaryColor={palette.secondary}
        analyserRef={analyserRef}
        posterRef={posterRef}
        rippleMapRef={rippleMapRef}
        bpm={currentTrack?.bpm || 118}
        energy={currentTrack?.energy ?? 0.82}
        currentTime={currentTime}
      />

      {/* Minimal top bar */}
      <header className="top-bar">
        <div className="brand">
          <span className="brand-mark" style={{ borderColor: palette.primary }} aria-hidden="true" />
          <span className="brand-name">REEL</span>
        </div>

        <nav aria-label="Playlist selector">
          <button
            type="button"
            className="minimal-trigger"
            aria-expanded={isDrawerOpen}
            aria-controls="playlist-drawer"
            onClick={() => setIsDrawerOpen((open) => !open)}
          >
            <span>{activePlaylist ? activePlaylist.name : "Playlists"}</span>
            <svg className="icon chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </nav>
      </header>

      {/* Main full-screen poster focal stage */}
      <main id="now-playing" className="poster-content">
        <section className="poster-billing" aria-live="polite">
          <p className="billing-kicker" style={{ color: palette.primary }}>
            {activePlaylist ? activePlaylist.name : "Playlist"}
          </p>
          <h1
            className="poster-title"
            style={{
              color: palette.titleColor,
              textShadow: `0 8px 36px rgba(0, 0, 0, 0.85), 0 0 42px ${palette.primary}44`
            }}
          >
            {currentTrack ? currentTrack.title : "No Track Selected"}
          </h1>
          {currentTrack?.artist ? <p className="poster-subtitle">{currentTrack.artist}</p> : null}

          {status.message ? (
            <div className={`status-banner ${status.isError ? "is-error" : ""}`} role="status">
              <span>{status.message}</span>
              {status.externalUrl ? (
                <a
                  className="status-link"
                  href={status.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open on YouTube
                </a>
              ) : null}
            </div>
          ) : null}
        </section>

        {isDrawerOpen ? (
          <aside id="playlist-drawer" className="playlist-drawer glass-surface" aria-label="Choose a playlist">
            <div className="drawer-header">
              <h2 className="drawer-title">Playlists</h2>
              <button
                type="button"
                className="drawer-close-btn"
                aria-label="Close playlist menu"
                onClick={() => setIsDrawerOpen(false)}
              >
                <svg className="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="playlist-grid" role="list">
              {PLAYLISTS.map((pl) => {
                const active = activePlaylist && activePlaylist.id === pl.id;
                const thumbSrc = playlistPosters[pl.id] || pl.poster;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    role="listitem"
                    className={`playlist-option ${active ? "is-active" : ""}`}
                    onClick={() => handleSelectPlaylist(pl)}
                  >
                    <div className="playlist-option-left">
                      <img
                        className="playlist-thumb"
                        src={thumbSrc}
                        alt=""
                        width="38"
                        height="38"
                        loading="lazy"
                      />
                      <span className="playlist-option-name">{pl.name}</span>
                    </div>
                    <span className="playlist-option-count">{pl.tracks.length}</span>
                  </button>
                );
              })}
            </div>
          </aside>
        ) : null}
      </main>

      {/* Cardless, compact bottom Now Playing bar */}
      <footer className="player-dock-wrap">
        <section className="now-playing-bar" aria-label="Now Playing controls">
          <div className="timeline-row">
            <span className="time-code">{formatTime(currentTime)}</span>
            <div className="scrubber-wrap">
              <label htmlFor="seek-slider" className="sr-only">
                Song progress
              </label>
              <input
                id="seek-slider"
                className="seek-slider"
                type="range"
                min="0"
                max={duration > 0 ? duration : 1}
                value={currentTime}
                step="0.1"
                disabled={!currentTrack}
                onChange={handleSeek}
                style={{
                  background: `linear-gradient(90deg, ${palette.primary} ${progressPct}%, rgba(0, 0, 0, 0.58) ${progressPct}%)`
                }}
                aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
              />
            </div>
            <span className="time-code">{formatTime(duration)}</span>
          </div>

          <div className="transport-buttons">
            <button
              type="button"
              className={`minimal-icon-btn ${shuffleOn ? "is-shuffle-active" : ""}`}
              style={shuffleOn ? { color: palette.primary } : undefined}
              disabled={!currentTrack}
              aria-pressed={shuffleOn}
              aria-label={shuffleOn ? "Random playback on" : "Random playback off"}
              title={shuffleOn ? "Random On" : "Random Off"}
              onClick={handleToggleShuffle}
            >
              <svg className="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
              </svg>
            </button>

            <button
              type="button"
              className="minimal-icon-btn"
              disabled={!currentTrack}
              aria-label="Previous song"
              title="Previous song (Left Arrow)"
              onClick={handlePrevious}
            >
              <svg className="icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 18l-9-6 9-6v12z" fill="currentColor" stroke="none" />
                <path d="M5 6v12" />
              </svg>
            </button>

            <button
              type="button"
              className={`play-btn ${isPlaying ? "is-playing" : ""}`}
              style={
                isPlaying
                  ? {
                    borderColor: palette.primary,
                    boxShadow: `0 0 24px ${palette.primary}66, inset 0 1px 0 rgba(255,255,255,0.4)`
                  }
                  : undefined
              }
              disabled={!currentTrack}
              aria-label={isPlaying ? "Pause" : "Play"}
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              onClick={togglePlayPause}
            >
              {isPlaying ? (
                <svg className="icon" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <rect x="6.5" y="5" width="3.5" height="14" rx="1" />
                  <rect x="14" y="5" width="3.5" height="14" rx="1" />
                </svg>
              ) : (
                <svg className="icon" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M8.5 5.2a.8.8 0 011.24-.67l10.2 6.8a.8.8 0 010 1.34l-10.2 6.8A.8.8 0 018.5 18.8V5.2z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className="minimal-icon-btn"
              disabled={!currentTrack}
              aria-label="Forward to next song"
              title="Next song (Right Arrow)"
              onClick={handleNext}
            >
              <svg className="icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 18l9-6-9-6v12z" fill="currentColor" stroke="none" />
                <path d="M19 6v12" />
              </svg>
            </button>

            <div className="volume-inline">
              <span className="volume-tooltip" aria-hidden="true">
                {isMuted || volume === 0 ? "Muted" : `${Math.round(volume * 100)}%`}
              </span>
              <button
                type="button"
                className="minimal-icon-btn"
                aria-label={isMuted ? "Unmute audio" : "Mute audio"}
                aria-pressed={isMuted}
                title={isMuted ? "Unmute" : "Mute"}
                onClick={toggleMute}
              >
                {isMuted || volume === 0 ? (
                  <svg className="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                    <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg className="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                    <path d="M15.5 8.5a5 5 0 010 7" strokeLinecap="round" />
                  </svg>
                )}
              </button>
              <label htmlFor="volume-slider" className="sr-only">
                Volume
              </label>
              <input
                id="volume-slider"
                className="volume-slider"
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                style={{
                  background: `linear-gradient(90deg, ${palette.primary} ${(isMuted ? 0 : volume) * 100}%, rgba(0, 0, 0, 0.58) ${(isMuted ? 0 : volume) * 100}%)`
                }}
              />
            </div>
          </div>
        </section>
      </footer>

      <div ref={ytHostRef} className="yt-player-host" aria-hidden="true" />
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
          if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
        }}
        onEnded={() => {
          setIsPlaying(false);
          handleNext();
        }}
        onError={() => {
          setIsPlaying(false);
          setStatus({ message: "Could not play audio file.", isError: true, externalUrl: "" });
        }}
      />
    </>
  );
}
