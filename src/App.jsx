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

const ALL_MIX_TRACKS = PLAYLISTS.flatMap((pl) =>
  pl.tracks.map((t) => ({
    ...t,
    sourcePlaylistId: pl.id,
    sourcePlaylistName: pl.name,
  }))
);

function getTrackVibe(track, playlistId = "") {
  if (!track) return "retro";
  const text = `${track.title || ""} ${track.artist || ""} ${playlistId || track.sourcePlaylistId || ""}`.toLowerCase();
  const bpm = track.bpm || 118;
  const energy = track.energy ?? 0.82;
  if (
    /lover|challa|mitti|softly|ishq|tainu|masakali|zoobi|manwa|do you know|admirin|back|rani/.test(text) ||
    energy < 0.76 ||
    bpm < 108
  ) {
    return "soul";
  }
  if (
    /swag|attitude|goat|case|clash|badshah|aujla|dj|mercy|born to shine|wavy|lemonade/.test(text) ||
    /swag/.test(playlistId || track.sourcePlaylistId || "")
  ) {
    return "swag";
  }
  if (
    /oldschool|folk|rdb|sukhbir|mehndi|kalandar|ghoomar|desert|bhangra|dhol|josh|party|wedding|nagada|mauja|patiala|tauba|tunak/.test(text) ||
    energy >= 0.88 ||
    bpm >= 124
  ) {
    return "josh";
  }
  return "retro";
}

function loadJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function pickVibeNextIndex(queue, currentIndex, playedIdsSet, skippedIdsSet, vibeProfile, likedSet) {
  if (!queue.length) return 0;
  const candidates = [];
  for (let i = 0; i < queue.length; i += 1) {
    if (i === currentIndex) continue;
    const t = queue[i];
    if (!t) continue;

    // Never suggest skipped songs if better options exist; heavily penalize played songs
    let score = skippedIdsSet.has(t.id) ? -50 : playedIdsSet.has(t.id) ? -8 : 6;

    const tags = Array.isArray(t.vibes) && t.vibes.length ? t.vibes : [getTrackVibe(t)];
    if (vibeProfile && vibeProfile.interactions > 0) {
      let tagAffinity = 0;
      tags.forEach((tag) => {
        tagAffinity += vibeProfile.tagScores?.[tag] || 0;
      });
      score += Math.max(-18, Math.min(18, tagAffinity * 1.6));

      if (vibeProfile.positiveCount > 0) {
        const bpmDiff = Math.abs((t.bpm || 118) - (vibeProfile.avgBpm || 118));
        score += Math.max(0, 2.5 - bpmDiff / 14);
        const energyDiff = Math.abs((t.energy ?? 0.82) - (vibeProfile.avgEnergy ?? 0.82));
        score += Math.max(0, 2.5 - energyDiff * 8);
      }
      if (likedSet.has(t.id)) score += 2.2;
    }

    score += Math.random() * 1.6;
    candidates.push({ idx: i, score });
  }
  if (!candidates.length) return (currentIndex + 1) % queue.length;
  candidates.sort((a, b) => b.score - a.score);
  const topPool = candidates.slice(0, Math.min(3, candidates.length));
  return topPool[Math.floor(Math.random() * topPool.length)].idx;
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function buildPosterQueryForTrack(track, playlistId = "", salt = 0) {
  const title = (track?.title || "").toLowerCase();
  const vibes = Array.isArray(track?.vibes) ? track.vibes : [];
  const isHaryanvi =
    playlistId === "haryanvi-pump-up" ||
    track?.sourcePlaylistId === "haryanvi-pump-up" ||
    vibes.includes("haryanvi");

  if (isHaryanvi) {
    if (/black ride|maruti|80 lakh|full set|financer|old money/.test(title)) {
      const indianCarPool = [
        "mahindra thar india",
        "mahindra scorpio suv india",
        "toyota fortuner india",
        "black suv car india road",
        "royal enfield bullet india"
      ];
      return indianCarPool[salt % indianCarPool.length];
    }
    if (/wake up|burst mode|tough|bhid mat|no favours|boom shaka/.test(title)) {
      const indianGymBodyPool = [
        "indian bodybuilder gym workout",
        "indian wrestler akhada kushti",
        "gym barbell workout dark india",
        "fitness muscular workout weights"
      ];
      return indianGymBodyPool[salt % indianGymBodyPool.length];
    }
    const jaatDesiPool = [
      "mahindra thar suv india",
      "mahindra scorpio black india",
      "royal enfield motorcycle india",
      "tractor haryana punjab farm sunset",
      "indian bodybuilder fitness gym",
      "indian wrestler akhada",
      "black suv highway india night",
      "rajasthani fort sunset india"
    ];
    return jaatDesiPool[salt % jaatDesiPool.length];
  }

  if (vibes.includes("soulful") || vibes.includes("chill") || /challa|tainu|lover|softly|ishq|mitti/.test(title)) {
    const soulPool = [
      "indian monsoon rain night street",
      "udaipur lake palace sunset india",
      "himachal misty mountains india",
      "varanasi ghat evening lights india"
    ];
    return soulPool[salt % soulPool.length];
  }

  if (vibes.includes("wedding") || vibes.includes("dance") || /wedding|baraat|maahi|chudiyan|saj dhaj|thumakda/.test(title)) {
    const wedPool = [
      "indian wedding lights baraat",
      "diwali fireworks night india",
      "jaipur palace lights night india"
    ];
    return wedPool[salt % wedPool.length];
  }

  if (vibes.includes("swag") || vibes.includes("hiphop") || /tashan|dhoom|pathaan|swag|goat|aujla|badshah/.test(title)) {
    const swagPool = [
      "mahindra thar black india",
      "sports car mumbai night india",
      "royal enfield bike night india",
      "mumbai marine drive night lights"
    ];
    return swagPool[salt % swagPool.length];
  }

  if (vibes.includes("bhangra") || vibes.includes("josh") || vibes.includes("old-school")) {
    const joshPool = [
      "punjab golden wheat field sunset india",
      "bhangra dance festival india",
      "tractor punjab village sunset",
      "bonfire night celebration india"
    ];
    return joshPool[salt % joshPool.length];
  }

  return "mahindra thar india highway sunset";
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
  const [mixAllMode, setMixAllMode] = useState(false);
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
  const [skipIntro, setSkipIntro] = useState(() => loadJsonStorage("sord_skip_intro_v1", false));
  const [isDrawerOpen, setIsDrawerOpen] = useState(true);
  const [isVibeMatched, setIsVibeMatched] = useState(false);
  const [likedIds, setLikedIds] = useState(() => loadJsonStorage("sord_liked_tracks_v1", []));
  const [vibeProfile, setVibeProfile] = useState(() =>
    loadJsonStorage("sord_vibe_profile_v1", {
      interactions: 0,
      positiveCount: 0,
      avgBpm: 118,
      avgEnergy: 0.82,
      tagScores: {}
    })
  );
  const [skippedIds, setSkippedIds] = useState(() => loadJsonStorage("sord_skipped_tracks_v1", []));
  const [status, setStatus] = useState({ message: "", isError: false, externalUrl: "" });
  const [posterFallback, setPosterFallback] = useState(false);
  const [isPosterSwitching, setIsPosterSwitching] = useState(false);
  const [swipeState, setSwipeState] = useState({
    active: false,
    dx: 0,
    phase: "idle" // 'idle' | 'dragging' | 'out-left' | 'out-right' | 'in'
  });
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
  const playlistStripRef = useRef(null);
  const vibeBorderRef = useRef(null);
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
  const playedIdsRef = useRef(new Set());
  const skippedIdsRef = useRef(new Set(skippedIds));
  const vibeRecordedTrackRef = useRef("");
  const listenSecondsRef = useRef(0);
  const swipeStartRef = useRef({ active: false, x: 0, y: 0, locked: false });
  const skipIntroRef = useRef(skipIntro);
  skipIntroRef.current = skipIntro;
  const posterResolvedRef = useRef(new Set());

  const isMobileDevice = useMemo(
    () =>
      typeof window !== "undefined" &&
      (window.innerWidth < 768 || window.matchMedia?.("(pointer: coarse)")?.matches),
    []
  );

  const likedSet = useMemo(() => new Set(likedIds), [likedIds]);

  const recordVibeSignal = useCallback((track, weight = 1) => {
    if (!track) return;
    const tags = Array.isArray(track.vibes) && track.vibes.length ? track.vibes : [getTrackVibe(track)];
    const bpm = track.bpm || 118;
    const energy = track.energy ?? 0.82;

    if (weight < 0) {
      skippedIdsRef.current.add(track.id);
      setSkippedIds((prev) => {
        if (prev.includes(track.id)) return prev;
        const next = [...prev.slice(-60), track.id];
        try {
          localStorage.setItem("sord_skipped_tracks_v1", JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    } else {
      skippedIdsRef.current.delete(track.id);
    }

    setVibeProfile((prev) => {
      const nextTagScores = { ...(prev.tagScores || {}) };
      tags.forEach((tag) => {
        nextTagScores[tag] = Math.max(-12, Math.min(20, (nextTagScores[tag] || 0) + weight));
      });
      const prevPos = prev.positiveCount || 0;
      const nextPos = weight > 0 ? prevPos + weight : prevPos;
      const next = {
        interactions: (prev.interactions || 0) + 1,
        positiveCount: nextPos,
        avgBpm: weight > 0 ? ((prev.avgBpm || 118) * prevPos + bpm * weight) / nextPos : prev.avgBpm || 118,
        avgEnergy: weight > 0 ? ((prev.avgEnergy ?? 0.82) * prevPos + energy * weight) / nextPos : prev.avgEnergy ?? 0.82,
        tagScores: nextTagScores
      };
      try {
        localStorage.setItem("sord_vibe_profile_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleToggleLike = useCallback(() => {
    const tr = currentTrackRef.current;
    if (!tr) return;
    setLikedIds((prev) => {
      const exists = prev.includes(tr.id);
      const next = exists ? prev.filter((id) => id !== tr.id) : [...prev, tr.id];
      try {
        localStorage.setItem("sord_liked_tracks_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      if (!exists) recordVibeSignal(tr, 3);
      return next;
    });
  }, [recordVibeSignal]);

  const currentTrack = queue[queueIndex] || null;
  currentTrackRef.current = currentTrack;
  const isHaryanvi = Boolean(
    currentTrack?.id?.startsWith("haryanvi-") ||
    currentTrack?.sourcePlaylistId === "haryanvi-pump-up" ||
    (!mixAllMode && activePlaylist?.id === "haryanvi-pump-up")
  );

  // Track listening duration; if user listens >= 35s or >= 55% of a song, learn their vibe
  useEffect(() => {
    listenSecondsRef.current = 0;
    vibeRecordedTrackRef.current = "";
    if (currentTrack?.id) playedIdsRef.current.add(currentTrack.id);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!isPlaying || !currentTrack) return undefined;
    const id = window.setInterval(() => {
      listenSecondsRef.current += 1;
      const dur = duration || 0;
      const ratio = dur > 10 ? currentTime / dur : 0;
      if (
        vibeRecordedTrackRef.current !== currentTrack.id &&
        (listenSecondsRef.current >= 35 || ratio >= 0.55)
      ) {
        vibeRecordedTrackRef.current = currentTrack.id;
        recordVibeSignal(currentTrack, 1.5);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, currentTrack, currentTime, duration, recordVibeSignal]);

  const staticYouTubeId = useMemo(
    () => (currentTrack ? extractYouTubeId(currentTrack.youtubeUrl) : null),
    [currentTrack]
  );
  const currentYouTubeId = staticYouTubeId || resolvedYtId;
  pendingVideoIdRef.current = currentYouTubeId;

  // Automatically resolve full-length YouTube videoId with fast fallback to iTunes audio on mobile/local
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
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 1800);

    fetch(`/.netlify/functions/yt-search?q=${encodeURIComponent(term)}`, {
      signal: controller.signal
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        window.clearTimeout(timeoutId);
        if (cancelled) return;
        if (data?.videoId) {
          ytCacheRef.current[currentTrack.id] = data.videoId;
          setResolvedYtId(data.videoId);
        } else if (pendingPlayRef.current && fallbackRef.current) {
          fallbackRef.current(currentTrack, true);
        }
      })
      .catch(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled && pendingPlayRef.current && fallbackRef.current) {
          fallbackRef.current(currentTrack, true);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [currentTrack, staticYouTubeId]);

  // Fast poster resolver & aggressive lookahead preloading (next 3 tracks cached before switch)
  useEffect(() => {
    if (!currentTrack) return undefined;
    setPosterFallback(false);
    let cancelled = false;

    const preloadAndStore = (tr, url) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (!cancelled) {
          setTrackPosters((prev) => (prev[tr.id] === url ? prev : { ...prev, [tr.id]: url }));
        }
      };
      img.src = url;
    };

    const resolveTrackPoster = async (tr, idxOffset) => {
      if (!tr || tr.posterUrl || posterResolvedRef.current.has(tr.id)) return;
      posterResolvedRef.current.add(tr.id);
      const salt = Math.floor(Math.random() * 100) + idxOffset;
      const query = buildPosterQueryForTrack(tr, activePlaylist?.id || "", salt);
      try {
        const res = await fetch(
          `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&aspect_ratio=wide&size=large&mature=false&page_size=12`
        );
        if (!res.ok) return;
        const data = await res.json();
        const valid = (data?.results || []).filter(
          (r) =>
            r?.url &&
            !/\.svg(\?|$)/i.test(r.url) &&
            (r.width || 1000) >= (r.height || 700)
        );
        if (!valid.length || cancelled) return;
        const fastPool = valid.filter((r) => !/upload\.wikimedia\.org/i.test(r.url));
        const pool = fastPool.length ? fastPool : valid;
        const chosen = pool[Math.floor(Math.random() * Math.min(5, pool.length))];
        if (chosen?.url && !cancelled) {
          preloadAndStore(tr, chosen.url);
        }
      } catch {
        // Fallback already set
      }
    };

    setTrackPosters((prev) => {
      const nextMap = { ...prev };
      if (!nextMap[currentTrack.id]) {
        nextMap[currentTrack.id] = pickRandomPosterForTrack(currentTrack, sessionSalt, activePlaylist?.id || "");
        resolveTrackPoster(currentTrack, 0);
      }
      const lookahead = [
        queue[(queueIndex + 1) % Math.max(1, queue.length)],
        queue[(queueIndex + 2) % Math.max(1, queue.length)],
        queue[(queueIndex + 3) % Math.max(1, queue.length)]
      ];
      lookahead.forEach((tr, i) => {
        if (tr && !nextMap[tr.id]) {
          const url = pickRandomPosterForTrack(tr, sessionSalt, activePlaylist?.id || "");
          nextMap[tr.id] = url;
          resolveTrackPoster(tr, i + 1);
        }
      });
      return nextMap;
    });

    return () => {
      cancelled = true;
    };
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

  const handleNext = useCallback(async (completedNormally = false) => {
    if (queue.length === 0) return;
    const tr = currentTrackRef.current;
    if (tr) {
      if (completedNormally) {
        if (vibeRecordedTrackRef.current !== tr.id) {
          vibeRecordedTrackRef.current = tr.id;
          recordVibeSignal(tr, 2.2);
        }
      } else {
        const dur = duration || 0;
        const ratio = dur > 10 ? currentTime / dur : 0;
        const isEarlySkip = listenSecondsRef.current < 22 && ratio < 0.35;
        if (isEarlySkip) {
          vibeRecordedTrackRef.current = tr.id;
          recordVibeSignal(tr, -2.2);
        } else if (vibeRecordedTrackRef.current !== tr.id && listenSecondsRef.current >= 22) {
          vibeRecordedTrackRef.current = tr.id;
          recordVibeSignal(tr, 1.2);
        }
      }
    }

    // Immediate seamless mix transition (no silence gap before switching)
    isTransitioningRef.current = true;
    setCurrentTime(skipIntroRef.current ? 10 : 0);
    setDuration(0);
    setStatus({ message: "", isError: false, externalUrl: "" });

    const useSmartVibe = mixAllMode || shuffleOn || (vibeProfile.interactions || 0) > 0;
    if (useSmartVibe) {
      const nextIdx = pickVibeNextIndex(
        queue,
        queueIndex,
        playedIdsRef.current,
        skippedIdsRef.current,
        vibeProfile,
        likedSet
      );
      setIsVibeMatched((vibeProfile.interactions || 0) > 0);
      setQueueIndex(nextIdx);
    } else if (queueIndex + 1 >= queue.length) {
      const pool = mixAllMode ? ALL_MIX_TRACKS : activePlaylist?.tracks || [];
      const nextList = shuffleOn ? shuffleTracks(pool) : pool.slice();
      setIsVibeMatched(false);
      setQueue(nextList);
      setQueueIndex(0);
    } else {
      setIsVibeMatched(false);
      setQueueIndex((prev) => prev + 1);
    }
    pendingPlayRef.current = true;
  }, [activePlaylist, currentTime, duration, likedSet, mixAllMode, queue, queueIndex, recordVibeSignal, shuffleOn, vibeProfile]);

  useEffect(() => {
    handleNextRef.current = handleNext;
  }, [handleNext]);

  const handlePrevious = useCallback(async () => {
    if (!activePlaylist && !mixAllMode) return;
    if (queue.length === 0) return;
    if (currentTime > 13) {
      const target = skipIntroRef.current ? 10 : 0;
      setCurrentTime(target);
      if (currentYouTubeId && ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.seekTo(target, true);
      } else if (audioRef.current) {
        audioRef.current.currentTime = target;
      }
      return;
    }
    isTransitioningRef.current = true;
    setCurrentTime(skipIntroRef.current ? 10 : 0);
    setDuration(0);
    setStatus({ message: "", isError: false, externalUrl: "" });
    setQueueIndex((prev) => (prev - 1 + queue.length) % queue.length);
    pendingPlayRef.current = true;
  }, [activePlaylist, currentTime, currentYouTubeId, mixAllMode, queue.length]);

  const handleToggleShuffle = useCallback(() => {
    const cur = queue[queueIndex];
    setMixAllMode((prevMix) => {
      const nextMix = !prevMix;
      if (nextMix) {
        setShuffleOn(true);
        const rest = shuffleTracks(ALL_MIX_TRACKS.filter((t) => !cur || t.id !== cur.id));
        setQueue(cur ? [cur, ...rest] : rest);
        setQueueIndex(0);
        setStatus({ message: "All-Playlist Random Mix On", isError: false, externalUrl: "" });
        window.setTimeout(() => setStatus({ message: "", isError: false, externalUrl: "" }), 1800);
      } else {
        setShuffleOn(false);
        const pool = activePlaylist ? activePlaylist.tracks : ALL_MIX_TRACKS;
        const ordered = pool.slice();
        const idx = cur ? ordered.findIndex((t) => t.id === cur.id) : 0;
        setQueue(ordered);
        setQueueIndex(idx >= 0 ? idx : 0);
      }
      return nextMix;
    });
  }, [activePlaylist, queue, queueIndex]);

  const handleSelectMixAll = useCallback(() => {
    setMixAllMode(true);
    setShuffleOn(true);
    setPosterFallback(false);
    const mixed = shuffleTracks(ALL_MIX_TRACKS);
    setQueue(mixed);
    setQueueIndex(0);
    setCurrentTime(0);
    setDuration(0);
    setIsVibeMatched((vibeProfile.interactions || 0) > 0);
    pendingPlayRef.current = true;
  }, [vibeProfile.interactions]);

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

      // Attach Web Audio AnalyserNode safely (skip on mobile/iOS if CORS/autoplay restricts)
      if (!audioCtxRef.current && !isMobileDevice) {
        try {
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
        } catch {
          // Graceful fallback: play directly via HTML5 audio
        }
      }
      if (audioCtxRef.current?.state === "suspended") {
        await audioCtxRef.current.resume().catch(() => { });
      }

      audioRef.current.src = previewUrl;
      audioRef.current.volume = mutedRef.current ? 0 : volumeRef.current;
      audioRef.current.muted = mutedRef.current;
      audioRef.current.load();

      if (skipIntroRef.current) {
        const applySkip = () => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 14) {
            audioRef.current.currentTime = 10;
          }
          audioRef.current?.removeEventListener("loadedmetadata", applySkip);
        };
        audioRef.current.addEventListener("loadedmetadata", applySkip);
      }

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
      const startSec = skipIntroRef.current ? 10 : 0;
      if (pendingPlayRef.current) {
        ytPlayerRef.current.loadVideoById({ videoId: currentYouTubeId, startSeconds: startSec });
      } else {
        ytPlayerRef.current.cueVideoById({ videoId: currentYouTubeId, startSeconds: startSec });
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
            const startSec = skipIntroRef.current ? 10 : 0;
            if (targetId && targetId !== initialId) {
              if (pendingPlayRef.current) e.target.loadVideoById({ videoId: targetId, startSeconds: startSec });
              else e.target.cueVideoById({ videoId: targetId, startSeconds: startSec });
            } else if (pendingPlayRef.current) {
              if (startSec > 0) e.target.seekTo(startSec, true);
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
              if (handleNextRef.current) handleNextRef.current(true);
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

  const handleToggleSkipIntro = useCallback(() => {
    setSkipIntro((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sord_skip_intro_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      if (next && currentTime < 10) {
        setCurrentTime(10);
        if (currentYouTubeId && ytPlayerRef.current && ytReadyRef.current) {
          ytPlayerRef.current.seekTo(10, true);
        } else if (audioRef.current && Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 14) {
          audioRef.current.currentTime = 10;
        }
      }
      return next;
    });
  }, [currentTime, currentYouTubeId]);

  const handleSelectPlaylist = (pl) => {
    setMixAllMode(false);
    setActivePlaylist(pl);
    setPosterFallback(false);
    setIsVibeMatched(false);
    setQueue(shuffleOn ? shuffleTracks(pl.tracks) : pl.tracks.slice());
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

  const handleSwipePointerDown = useCallback((e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest("button, input, a, #playlist-strip, .player-dock-wrap, .top-bar")) {
      return;
    }
    swipeStartRef.current = {
      active: true,
      x: e.clientX,
      y: e.clientY,
      locked: false
    };
  }, []);

  const handleSwipePointerMove = useCallback((e) => {
    const st = swipeStartRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    if (!st.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        st.active = false;
        return;
      }
      st.locked = true;
    }
    setSwipeState({ active: true, dx, phase: "dragging" });
  }, []);

  const handleSwipePointerEnd = useCallback(
    (e) => {
      const st = swipeStartRef.current;
      if (!st.active) return;
      st.active = false;
      const dx = e.clientX - st.x;
      if (!st.locked || Math.abs(dx) < 75) {
        setSwipeState({ active: false, dx: 0, phase: "idle" });
        return;
      }
      const dir = dx < 0 ? "out-left" : "out-right";
      setSwipeState({ active: false, dx: dir === "out-left" ? -420 : 420, phase: dir });
      window.setTimeout(() => {
        if (dir === "out-left") {
          if (handleNextRef.current) handleNextRef.current(false);
        } else {
          handlePrevious();
        }
        setSwipeState({ active: false, dx: 0, phase: "in" });
        window.setTimeout(() => {
          setSwipeState({ active: false, dx: 0, phase: "idle" });
        }, 260);
      }, 180);
    },
    [handlePrevious]
  );

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const swipeTransformStyle = useMemo(() => {
    if (swipeState.phase === "dragging") {
      const rot = Math.max(-14, Math.min(14, swipeState.dx * 0.038));
      const dropY = Math.min(24, Math.abs(swipeState.dx) * 0.05);
      const op = Math.max(0.42, 1 - Math.abs(swipeState.dx) / 520);
      return {
        transform: `translate3d(${swipeState.dx}px, ${dropY}px, 0) rotate(${rot}deg)`,
        opacity: op,
        transition: "none"
      };
    }
    if (swipeState.phase === "out-left") {
      return {
        transform: "translate3d(-105vw, 24px, 0) rotate(-14deg)",
        opacity: 0,
        transition: "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease"
      };
    }
    if (swipeState.phase === "out-right") {
      return {
        transform: "translate3d(105vw, 24px, 0) rotate(14deg)",
        opacity: 0,
        transition: "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease"
      };
    }
    if (swipeState.phase === "in") {
      return {
        transform: "translate3d(0, 0, 0) scale(1)",
        opacity: 1,
        transition: "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease"
      };
    }
    return {
      transform: "translate3d(0, 0, 0) rotate(0deg)",
      opacity: 1,
      transition: "transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease"
    };
  }, [swipeState]);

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

      {/* Full-screen clear poster with water, burn, 3D fold, and card-swipe */}
      <div
        className={`poster-stage swipe-card-layer ${swipeState.phase === "dragging" ? "is-dragging" : ""}`}
        style={swipeTransformStyle}
        aria-hidden="true"
      >
          <img
            ref={posterRef}
            className={`poster-image ${isPosterSwitching ? "is-switching" : ""}`}
            style={isMobileDevice ? undefined : { filter: "url(#water-ripple)" }}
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
          <div
            ref={vibeBorderRef}
            className={`haryanvi-vibe-border ${isHaryanvi ? "is-active" : ""}`}
            style={{ "--border-accent": palette.primary }}
          />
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
          playlistStripRef={playlistStripRef}
          borderRef={vibeBorderRef}
          isHaryanvi={isHaryanvi}
          bpm={currentTrack?.bpm || 118}
          energy={currentTrack?.energy ?? 0.82}
          currentTime={currentTime}
        />

        {/* Minimal top bar + Animated Swipeable Playlist Icons Strip */}
        <header className="top-bar">
          <div className="top-left">
            <div className="brand">
              <span className="brand-mark" style={{ borderColor: palette.primary }} aria-hidden="true" />
              <span className="brand-name">REEL</span>
            </div>
            <button
              type="button"
              role="switch"
              className={`skip-intro-toggle ${skipIntro ? "is-on" : ""}`}
              style={{ "--toggle-accent": palette.primary }}
              aria-checked={skipIntro}
              title={skipIntro ? "Skip first 10 seconds: On" : "Skip first 10 seconds: Off"}
              onClick={handleToggleSkipIntro}
            >
              <span className="skip-intro-label">Skip 10s</span>
              <span className="toggle-track" aria-hidden="true">
                <span className="toggle-thumb" />
              </span>
            </button>
          </div>

          <nav aria-label="Playlist selector">
            <button
              type="button"
              className="minimal-trigger"
              aria-expanded={isDrawerOpen}
              aria-controls="playlist-strip"
              onClick={() => setIsDrawerOpen((open) => !open)}
            >
              <span>{mixAllMode ? "All Mix" : activePlaylist ? activePlaylist.name : "Playlists"}</span>
              <svg className="icon chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </nav>
        </header>

        <section
          id="playlist-strip"
          className={`top-playlist-strip ${isDrawerOpen ? "is-open" : "is-closed"}`}
          aria-label="Swipeable playlists"
        >
          <div ref={playlistStripRef} className="playlist-scroll-track">
            <button
              type="button"
              className={`playlist-icon-tile ${mixAllMode ? "is-active" : ""}`}
              onClick={handleSelectMixAll}
              aria-pressed={mixAllMode}
              style={{
                "--tile-index": 0,
                ...(mixAllMode ? { "--tile-accent": palette.primary } : {})
              }}
            >
              <div className="playlist-icon-thumb mix-thumb">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
                </svg>
                <span className="tile-sheen" aria-hidden="true" />
              </div>
              <span className="playlist-icon-label">All Mix</span>
            </button>

            {PLAYLISTS.map((pl, index) => {
              const active = !mixAllMode && activePlaylist && activePlaylist.id === pl.id;
              const thumbSrc = playlistPosters[pl.id] || pl.poster;
              return (
                <button
                  key={pl.id}
                  type="button"
                  className={`playlist-icon-tile ${active ? "is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => handleSelectPlaylist(pl)}
                  style={{
                    "--tile-index": index + 1,
                    ...(active ? { "--tile-accent": palette.primary } : {})
                  }}
                >
                  <div className="playlist-icon-thumb">
                    <img src={thumbSrc} alt="" width="60" height="60" loading="lazy" />
                    <span className="tile-sheen" aria-hidden="true" />
                    <span className="tile-count-dot">{pl.tracks.length}</span>
                  </div>
                  <span className="playlist-icon-label">{pl.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main full-screen poster focal stage (swipe left/right on PC & mobile) */}
        <main
          id="now-playing"
          className="poster-content swipe-card-surface"
              onPointerDown={handleSwipePointerDown}
              onPointerMove={handleSwipePointerMove}
              onPointerUp={handleSwipePointerEnd}
              onPointerCancel={handleSwipePointerEnd}
            >
              {swipeState.phase === "dragging" && Math.abs(swipeState.dx) > 36 && (
                <div
                  className={`swipe-hint-pill ${swipeState.dx < 0 ? "is-left" : "is-right"}`}
                  style={{ opacity: Math.min(1, (Math.abs(swipeState.dx) - 36) / 60) }}
                >
                  {swipeState.dx < 0 ? "Next Song →" : "← Previous Song"}
                </div>
              )}
              <section className="poster-billing" style={swipeTransformStyle} aria-live="polite">
                <div className="billing-meta-row">
                  <p className="billing-kicker" style={{ color: palette.primary }}>
                    {mixAllMode
                      ? `ALL MIX · ${currentTrack?.sourcePlaylistName || "Random"}`
                      : activePlaylist
                        ? activePlaylist.name
                        : "Playlist"}
                  </p>
                  {isVibeMatched && (
                    <span className="vibe-badge" style={{ borderColor: `${palette.primary}66`, color: palette.primary }}>
                      ✦ Vibe Match
                    </span>
                  )}
                  {Array.isArray(currentTrack?.vibes) &&
                    currentTrack.vibes.slice(0, 3).map((tag) => (
                      <span key={tag} className="vibe-tag-pill">
                        #{tag}
                      </span>
                    ))}
                </div>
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
                    className={`minimal-icon-btn ${mixAllMode ? "is-shuffle-active" : ""}`}
                    style={mixAllMode ? { color: palette.primary } : undefined}
                    disabled={!currentTrack}
                    aria-pressed={mixAllMode}
                    aria-label={mixAllMode ? "All-playlist random mix on" : "All-playlist random mix off"}
                    title={mixAllMode ? "All-Playlist Mix On" : "Mix All Playlists"}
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
                    style={{ "--play-accent": palette.primary }}
                    disabled={!currentTrack}
                    aria-label={isPlaying ? "Pause" : "Play"}
                    title={isPlaying ? "Pause (Space)" : "Play (Space)"}
                    onClick={togglePlayPause}
                  >
                    {isPlaying ? (
                      <svg className="icon play-icon" viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
                        <rect x="6.5" y="5" width="3.8" height="14" rx="1.9" />
                        <rect x="13.7" y="5" width="3.8" height="14" rx="1.9" />
                      </svg>
                    ) : (
                      <svg className="icon play-icon is-play" viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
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
                    onClick={() => handleNext(false)}
                  >
                    <svg className="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 18l9-6-9-6v12z" fill="currentColor" stroke="none" />
                      <path d="M19 6v12" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    className={`minimal-icon-btn heart-btn ${currentTrack && likedSet.has(currentTrack.id) ? "is-liked" : ""}`}
                    disabled={!currentTrack}
                    aria-pressed={Boolean(currentTrack && likedSet.has(currentTrack.id))}
                    aria-label="Like this song vibe"
                    title="Heart this vibe"
                    onClick={handleToggleLike}
                  >
                    <svg
                      className="icon"
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill={currentTrack && likedSet.has(currentTrack.id) ? "#ff4d6d" : "none"}
                      stroke={currentTrack && likedSet.has(currentTrack.id) ? "#ff4d6d" : "currentColor"}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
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
                handleNext(true);
              }}
              onError={() => {
                setIsPlaying(false);
                setStatus({ message: "Could not play audio file.", isError: true, externalUrl: "" });
              }}
            />
          </>
          );
}
