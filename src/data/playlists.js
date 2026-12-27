export function extractYouTubeId(rawUrl) {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      const v = url.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split("/").filter(Boolean);
      if ((parts[0] === "shorts" || parts[0] === "embed") && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const PLAYLISTS = [
  {
    id: "featured-reel",
    name: "Featured Reel",
    description: "Curated cinema soundtrack.",
    poster: "https://images.hdqwalls.com/download/iron-man-mechanical-avenger-co-1366x768.jpg",
    accentHex: "#e5a93c",
    tracks: [
      {
        id: "dupatta-tera-nau-rang",
        title: "Dupatta Tera Nau Rang",
        artist: "",
        bpm: 106,
        energy: 0.72,
        youtubeUrl: "https://www.youtube.com/watch?v=W2mjfazc9eM&list=RDW2mjfazc9eM&start_radio=1",
        posterUrl: ""
      },
      {
        id: "twist",
        title: "Twist",
        artist: "",
        bpm: 126,
        energy: 0.92,
        youtubeUrl: "https://www.youtube.com/watch?v=KgmeL_xuB0I",
        posterUrl: ""
      },
      {
        id: "challa-lyric-video",
        title: "Challa",
        artist: "",
        bpm: 98,
        energy: 0.65,
        youtubeUrl: "https://www.youtube.com/watch?v=l4EuF-mR-KY&list=RDl4EuF-mR-KY&start_radio=1",
        posterUrl: ""
      },
      {
        id: "saj-dhaj-ke",
        title: "Saj Dhaj Ke Tashan Mein Rehna",
        artist: "",
        bpm: 118,
        energy: 0.86,
        youtubeUrl: "https://www.youtube.com/watch?v=C87WJjQKLNI",
        posterUrl: ""
      },
      {
        id: "nagada-nagada",
        title: "Nagada Nagada",
        artist: "",
        bpm: 132,
        energy: 0.96,
        youtubeUrl: "https://www.youtube.com/watch?v=mS9J-a5W1Xc",
        posterUrl: ""
      },
      {
        id: "mast-kalandar",
        title: "Mast Kalandar",
        artist: "",
        bpm: 124,
        energy: 0.9,
        youtubeUrl: "https://www.youtube.com/watch?v=R2V7z69w1qM",
        posterUrl: ""
      },
      {
        id: "tainu-leke",
        title: "Tainu Leke",
        artist: "",
        bpm: 92,
        energy: 0.58,
        youtubeUrl: "https://www.youtube.com/watch?v=Cu3QpWEfqgg",
        posterUrl: ""
      },
      {
        id: "bhootni-ke",
        title: "Bhootni Ke",
        artist: "",
        bpm: 128,
        energy: 0.94,
        youtubeUrl: "https://www.youtube.com/watch?v=jkT3Fwcqwr0",
        posterUrl: ""
      },
      {
        id: "maston-ka-jhund",
        title: "Maston Ka Jhund",
        artist: "",
        bpm: 134,
        energy: 0.95,
        youtubeUrl: "https://www.youtube.com/watch?v=yWeVII7qF3A",
        posterUrl: ""
      }
    ]
  }
];
