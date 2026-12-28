import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PLAYLISTS, extractYouTubeId } from "./data/playlists.js";
import Visualizer from "./components/Visualizer.jsx";

function formatTime(sec) {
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

function pickRandomPosterForTrack(track, sessionSalt, playlistId = "", prevPoster = "") {
  if (!track) return "/posters/ironman-poster.jpg";
  if (track.posterUrl) return track.posterUrl;

  const text = `${track.title || ""} ${track.artist || ""} ${playlistId || ""}`.toLowerCase();
  const bpm = track.bpm || 118;
  const energy = track.energy ?? 0.82;

  let themes;
  if (
    /lover|challa|mitti|softly|ishq|tainu|masakali|zoobi|manwa|do you know|admirin|back|rani/.test(text) ||
    energy < 0.76 ||
    bpm < 108
  ) {
    // Romantic / soulful / chill vibe
    themes = [
      "golden-hour-rain", "moonlit-ocean", "misty-mountains", "warm-sunset-clouds",
      "starry-lake", "amber-dusk-field", "soft-twilight-sky", "candle-bokeh-night"
    ];
  } else if (
    /swag|attitude|goat|case|clash|badshah|aujla|dj|mercy|born to shine|wavy|lemonade/.test(text) ||
    /swag/.test(playlistId)
  ) {
    // Swag / attitude / night-drive vibe
    themes = [
      "midnight-neon-rain", "dark-tokyo-street", "crimson-city-night", "smoked-stage-lights",
      "asphalt-reflections", "cyber-skyline-dusk", "obsidian-aurora", "neon-highway-blur"
    ];
  } else if (
    /oldschool|folk|rdb|sukhbir|mehndi|kalandar|ghoomar|desert|bhangra|dhol|josh|party|wedding|nagada|mauja|patiala|tauba|tunak/.test(text) ||
    energy >= 0.88 ||
    bpm >= 124
  ) {
    // High-energy josh / bhangra / party vibe
    themes = [
      "fire-sparks-night", "concert-laser-crowd", "festival-bonfire-glow", "golden-stage-smoke",
      "sunset-palms-party", "vibrant-fireworks-sky", "electric-crowd-lights", "warm-ember-horizon"
    ];
  } else {
    // Balanced cinematic / retro vibe
    themes = [
      "vintage-cinema-glow", "desert-highway-sunset", "terracotta-dusk", "coastal-horizon",
      "warm-studio-lights", "alpine-evening", "city-sunset-bokeh", "twilight-clouds"
    ];
  }

  const idx = Math.floor(Math.random() * themes.length);
  const seed = `${themes[idx]}-${track.id}-${sessionSalt}`;
  const candidate = `https://picsum.photos/seed/${encodeURIComponent(seed)}/1600/900`;
  if (candidate === prevPoster) {
    return `https://picsum.photos/seed/${encodeURIComponent(`${seed}-v2`)}/1600/900`;
  }
  return candidate;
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
  const [status, setStatus] = useState({ message: "", isError: false, externalUrl: "" });
  const [posterFallback, setPosterFallback] = useState(false);
  const [isPosterSwitching, setIsPosterSwitching] = useState(false);
  const [trackPosters, setTrackPosters] = useState({});
  const [sessionSalt] = useState(() => Math.random().toString(36).slice(2, 7));
  const [resolvedYtId, setResolvedYtId] = useState(null);
  const [playlistPosters, setPlaylistPosters] = useState({});
  const [palette, setPalette] = useState({
    primary: "#e5a93c",
    secondary: "#f4f1ea",
    titleColor: "#f7f3eb"
  });

  const posterRef = useRef(null);
  const burnRef = useRef(null);
  const rippleMapRef = useRef(null);
  const rippleTurbRef = useRef(null);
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
  const isTransitioningRef = useRef(false);
  const fadeTimerRef = useRef(null);

  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);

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

  // Assign a unique, high-quality text-free random poster for every song & preload next 2
  useEffect(() => {
    if (!currentTrack) return;
    setPosterFallback(false);
    setTrackPosters((prev) => {
      const nextMap = { ...prev };
      if (!nextMap[currentTrack.id]) {
        nextMap[currentTrack.id] = pickRandomPosterForTrack(currentTrack, sessionSalt, activePlaylist?.id || "");
      }
      const next1 = queue[(queueIndex + 1) % Math.max(1, queue.length)];
      const next2 = queue[(queueIndex + 2) % Math.max(1, queue.length)];
      [next1, next2].forEach((tr) => {
        if (tr && !nextMap[tr.id]) {
          const url = pickRandomPosterForTrack(tr, sessionSalt, activePlaylist?.id || "");
          nextMap[tr.id] = url;
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.src = url;
        }
      });
      return nextMap;
    });
  }, [activePlaylist?.id, currentTrack, queue, queueIndex, sessionSalt]);

  // Assign clean, text-free high-res posters for each playlist in the drawer (no YT thumbnails)
  useEffect(() => {
    const next = {};
    PLAYLISTS.forEach((pl, idx) => {
      next[pl.id] = `https://picsum.photos/seed/${encodeURIComponent(`${pl.id}-cover-${idx}`)}/800/450`;
    });
    setPlaylistPosters(next);
  }, []);

  const activePoster = useMemo(() => {
    if (posterFallback) return "/posters/ironman-poster.jpg";
    if (currentTrack && trackPosters[currentTrack.id]) {
      return trackPosters[currentTrack.id];
    }
    if (!activePlaylist) return "/posters/ironman-poster.jpg";
    return activePlaylist.poster;
  }, [activePlaylist, currentTrack, posterFallback, trackPosters]);

  // Pre-fetch the next 3 tracks' YouTube IDs so clicking Next has 0 delay
  useEffect(() => {
    if (!queue.length) return undefined;
    let cancelled = false;
    const lookahead = [
      queue[(queueIndex + 1) % queue.length],
      queue[(queueIndex + 2) % queue.length],
      queue[(queueIndex + 3) % queue.length]
    ];

    lookahead.forEach((tr) => {
      if (!tr || extractYouTubeId(tr.youtubeUrl) || ytCacheRef.current[tr.id]) return;
      const term = tr.artist ? `${tr.title} ${tr.artist}` : tr.title;
      fetch(`/.netlify/functions/yt-search?q=${encodeURIComponent(term)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data?.videoId) {
            ytCacheRef.current[tr.id] = data.videoId;
          }
        })
        .catch(() => { });
    });

    return () => {
      cancelled = true;
    };
  }, [queue, queueIndex]);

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
      if (fadeTimerRef.current) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      const audio = audioRef.current;
      const yt = ytPlayerRef.current;
      const hasHtmlAudio = audio && !audio.paused && audio.src;
      const hasYt = yt && ytReadyRef.current && isPlaying;

      if (!hasHtmlAudio && !hasYt) {
        resolve();
        return;
      }

      const steps = 10;
      const stepMs = 26;
      let count = 0;
      const startVol = mutedRef.current ? 0 : volumeRef.current;

      fadeTimerRef.current = window.setInterval(() => {
        count += 1;
        const factor = Math.max(0.08, 1 - (count / steps) * 0.92);
        const v = startVol * factor;
        if (hasHtmlAudio) audio.volume = v;
        if (hasYt && typeof yt.setVolume === "function") yt.setVolume(Math.round(v * 100));

        if (count >= steps) {
          window.clearInterval(fadeTimerRef.current);
          fadeTimerRef.current = null;
          resolve();
        }
      }, stepMs);
    });
  }, [isPlaying]);

  const fadeInAudio = useCallback(() => {
    if (fadeTimerRef.current) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    const targetVol = mutedRef.current ? 0 : volumeRef.current;
    if (targetVol <= 0) return;

    const audio = audioRef.current;
    const yt = ytPlayerRef.current;
    const steps = 14;
    const stepMs = 34;
    let count = 0;

    if (audio && audio.src) audio.volume = Math.min(targetVol, targetVol * 0.08);
    if (yt && ytReadyRef.current && typeof yt.setVolume === "function") {
      yt.setVolume(Math.round(targetVol * 8));
    }

    fadeTimerRef.current = window.setInterval(() => {
      count += 1;
      const v = targetVol * (0.08 + 0.92 * Math.min(1, count / steps));
      if (audio && audio.src) audio.volume = v;
      if (yt && ytReadyRef.current && typeof yt.setVolume === "function") yt.setVolume(Math.round(v * 100));
      if (count >= steps) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    }, stepMs);
  }, []);

  const handleNext = useCallback(async () => {
    if (!activePlaylist || queue.length === 0) return;
    isTransitioningRef.current = true;
    await fadeOutCurrentAudio();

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
  }, [activePlaylist, fadeOutCurrentAudio, queue.length, queueIndex, shuffleOn]);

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
    isTransitioningRef.current = true;
    await fadeOutCurrentAudio();

    setCurrentTime(0);
    setDuration(0);
    setStatus({ message: "", isError: false, externalUrl: "" });
    setQueueIndex((prev) => (prev - 1 + queue.length) % queue.length);
    pendingPlayRef.current = true;
  }, [activePlaylist, currentTime, currentYouTubeId, fadeOutCurrentAudio, queue.length]);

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

      // Artwork handled by random text-free poster system

      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          const src = ctx.createMediaElementSource(audioRef.current);
          src.connect(analyser);
          analyser.connect(ctx.destination);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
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
      // Do not cut current audio abruptly while next track ID resolves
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
              isTransitioningRef.current = false;
              fadeInAudio();
              setIsPlaying(true);
              setStatus({ message: "", isError: false, externalUrl: "" });
              startYtPolling();
            } else if (e.data === window.YT.PlayerState.PAUSED) {
              if (!isTransitioningRef.current) {
                setIsPlaying(false);
                stopYtPolling();
              }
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

  const handleSelectPlaylist = (pl) => {
    setIsDrawerOpen(false);
    setActivePlaylist(pl);
    setPosterFallback(false);
    setQueue(shuffleTracks(pl.tracks));
    setQueueIndex(0);
    setCurrentTime(0);
    setDuration(0);
    pendingPlayRef.current = true;
  };

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && isDrawerOpen) {
        e.preventDefault();
        setIsDrawerOpen(false);
        return;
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
  }, [isDrawerOpen, togglePlayPause, handleNext, handlePrevious]);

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
              ref={rippleTurbRef}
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

      {/* Full-screen clear poster with water, burn, and 3D fold effects */}
      <div className="poster-stage" aria-hidden="true">
        <img
          ref={posterRef}
          className={`poster-image ${isPosterSwitching ? "is-switching" : ""}`}
          style={{ filter: "url(#water-ripple)" }}
          src={activePoster}
          crossOrigin="anonymous"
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
        <div ref={burnRef} className="film-burn-layer" />
      </div>

      {/* Audio-reactive visualizer + water/burn/fold poster effects */}
      <Visualizer
        isPlaying={isPlaying}
        primaryColor={palette.primary}
        secondaryColor={palette.secondary}
        analyserRef={analyserRef}
        posterRef={posterRef}
        burnRef={burnRef}
        rippleMapRef={rippleMapRef}
        rippleTurbRef={rippleTurbRef}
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
              <svg className="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
              <svg className="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 18l-9-6 9-6v12z" fill="currentColor" stroke="none" />
                <path d="M5 6v12" />
              </svg>
            </button>

            <button
              type="button"
              className={`play-btn ${isPlaying ? "is-playing" : ""}`}
              style={isPlaying ? { color: palette.primary } : undefined}
              disabled={!currentTrack}
              aria-label={isPlaying ? "Pause" : "Play"}
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              onClick={togglePlayPause}
            >
              {isPlaying ? (
                <svg className="icon" viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="4.5" width="4.2" height="15" rx="1.2" />
                  <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" />
                </svg>
              ) : (
                <svg className="icon" viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
                  <path d="M7.5 4.8a1 1 0 011.54-.84l11.2 7.2a1 1 0 010 1.68l-11.2 7.2A1 1 0 017.5 19.2V4.8z" />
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
              <svg className="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
                  <svg className="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                    <path d="M22 9l-6 6M16 9l6 6" />
                  </svg>
                ) : (
                  <svg className="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                    <path d="M15.5 8.5a5 5 0 010 7" />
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
