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

const DEFAULT_POSTER = "/posters/ironman-poster.jpg";

function makeTracks(playlistId, items) {
  return items.map((item, idx) => {
    if (typeof item === "string") {
      return {
        id: `${playlistId}-${idx + 1}`,
        title: item,
        artist: "",
        bpm: 118,
        energy: 0.82,
        youtubeUrl: "",
        posterUrl: ""
      };
    }
    return {
      id: `${playlistId}-${idx + 1}`,
      title: item.title,
      artist: item.artist || "",
      bpm: item.bpm || 118,
      energy: item.energy ?? 0.82,
      youtubeUrl: item.youtubeUrl || "",
      posterUrl: item.posterUrl || ""
    };
  });
}

export const PLAYLISTS = [
  {
    id: "bollywood-swag-tashan",
    name: "Bollywood Swag & Tashan",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("swag", [
      { title: "Tashan Mein", bpm: 122, energy: 0.88 },
      { title: "Mauja Hi Mauja", bpm: 128, energy: 0.92 },
      { title: "Nagada Baja", bpm: 130, energy: 0.94 },
      { title: "Dhan Te Nan", bpm: 124, energy: 0.93 },
      { title: "Dance Pe Chance", bpm: 126, energy: 0.9 },
      { title: "Twist", artist: "Love Aaj Kal", bpm: 126, energy: 0.92, youtubeUrl: "https://www.youtube.com/watch?v=KgmeL_xuB0I" },
      { title: "Uff Teri Adaa", bpm: 124, energy: 0.88 },
      { title: "Galti Se Mistake", bpm: 126, energy: 0.9 },
      { title: "Jhoome Jo Pathaan", bpm: 116, energy: 0.88 },
      { title: "Badtameez Dil", bpm: 132, energy: 0.94 },
      { title: "Dilliwaali Girlfriend", bpm: 128, energy: 0.9 },
      { title: "Hookah Bar", bpm: 124, energy: 0.86 },
      { title: "Chikni Chameli", bpm: 130, energy: 0.94 },
      { title: "Dhating Naach", bpm: 128, energy: 0.92 },
      { title: "Tattad Tattad", bpm: 130, energy: 0.93 },
      { title: "Lahu Munh Lag Gaya", bpm: 122, energy: 0.86 },
      { title: "Malang", artist: "Dhoom 3", bpm: 126, energy: 0.9 },
      { title: "Dhoom Again", bpm: 128, energy: 0.92 },
      { title: "Crazy Kiya Re", bpm: 124, energy: 0.88 },
      { title: "Where's the Party Tonight", bpm: 126, energy: 0.9 }
    ])
  },
  {
    id: "punjabi-desi-swag",
    name: "Punjabi & Desi Swag",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("punjabi", [
      { title: "Challa", artist: "Jab Tak Hai Jaan", bpm: 98, energy: 0.65, youtubeUrl: "https://www.youtube.com/watch?v=l4EuF-mR-KY&list=RDl4EuF-mR-KY&start_radio=1" },
      { title: "Saadi Galli Aaja", bpm: 102, energy: 0.72 },
      { title: "Dil Chori", bpm: 124, energy: 0.9 },
      { title: "Suit Suit", artist: "Guru Randhawa", bpm: 112, energy: 0.82 },
      { title: "High Rated Gabru", bpm: 110, energy: 0.84 },
      { title: "Lahore", bpm: 108, energy: 0.8 },
      { title: "Patola", bpm: 114, energy: 0.84 },
      { title: "Morni Banke", bpm: 124, energy: 0.9 },
      { title: "Laung Laachi", bpm: 106, energy: 0.76 },
      { title: "Tareefan", bpm: 100, energy: 0.74 },
      { title: "Proper Patola", bpm: 116, energy: 0.86 },
      { title: "Kar Gayi Chull", bpm: 122, energy: 0.9 },
      { title: "Saturday Saturday", bpm: 128, energy: 0.92 },
      { title: "Sadi Ke Fall Sa", bpm: 124, energy: 0.88 },
      { title: "Sweety Tera Drama", bpm: 122, energy: 0.86 },
      { title: "Kukkad", bpm: 126, energy: 0.9 },
      { title: "Jhak Maar Ke", bpm: 124, energy: 0.88 },
      { title: "Punjaban", bpm: 122, energy: 0.88 },
      { title: "Sauda Khara Khara", bpm: 128, energy: 0.94 },
      { title: "Aahun Aahun", bpm: 124, energy: 0.9 }
    ])
  },
  {
    id: "wedding-baraat-dance",
    name: "Wedding & Baraat Dance",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("wedding", [
      { title: "Nagada Nagada", bpm: 132, energy: 0.96, youtubeUrl: "https://www.youtube.com/watch?v=mS9J-a5W1Xc" },
      { title: "Saj Dhaj Ke", bpm: 118, energy: 0.86, youtubeUrl: "https://www.youtube.com/watch?v=C87WJjQKLNI" },
      { title: "Ainvayi Ainvayi", bpm: 126, energy: 0.92 },
      { title: "London Thumakda", bpm: 128, energy: 0.93 },
      { title: "Gallan Goodiyaan", bpm: 126, energy: 0.92 },
      { title: "Bole Chudiyan", bpm: 114, energy: 0.82 },
      { title: "Maahi Ve", bpm: 120, energy: 0.86 },
      { title: "Say Shava Shava", bpm: 122, energy: 0.88 },
      { title: "Nach Baliye", bpm: 124, energy: 0.88 },
      { title: "Nachde Ne Saare", bpm: 126, energy: 0.9 },
      { title: "Nach Punjaban", bpm: 128, energy: 0.92 },
      { title: "Aaja Nachle", bpm: 124, energy: 0.9 },
      { title: "Navrai Majhi", bpm: 118, energy: 0.84 },
      { title: "Mehndi Laga Ke Rakhna", bpm: 116, energy: 0.82 },
      { title: "Sasural Genda Phool", bpm: 112, energy: 0.8 },
      { title: "Dholna", artist: "Dil Toh Pagal Hai", bpm: 108, energy: 0.76 },
      { title: "Dhol Baje", bpm: 128, energy: 0.92 },
      { title: "Tainu Leke", bpm: 92, energy: 0.62, youtubeUrl: "https://www.youtube.com/watch?v=Cu3QpWEfqgg" },
      { title: "Chhalka Chhalka Re", bpm: 116, energy: 0.82 },
      { title: "Tenu Leke", bpm: 94, energy: 0.64 },
      { title: "Dupatta Tera Nau Rang", bpm: 106, energy: 0.72, youtubeUrl: "https://www.youtube.com/watch?v=W2mjfazc9eM&list=RDW2mjfazc9eM&start_radio=1" }
    ])
  },
  {
    id: "desi-folk-high-energy",
    name: "Desi, Folk & High-Energy",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("folk", [
      { title: "Mast Kalandar", bpm: 124, energy: 0.9, youtubeUrl: "https://www.youtube.com/watch?v=TNLNV20aMGU" },
      { title: "Dholida", bpm: 128, energy: 0.92 },
      { title: "Shubhaarambh", bpm: 122, energy: 0.88 },
      { title: "Udi Udi Jaye", bpm: 120, energy: 0.86 },
      { title: "Khalibali", bpm: 126, energy: 0.94 },
      { title: "Ghoomar", bpm: 104, energy: 0.78 },
      { title: "Malhari", bpm: 134, energy: 0.98 },
      { title: "Zingaat", bpm: 136, energy: 0.96 },
      { title: "Jhingaat", bpm: 136, energy: 0.96 },
      { title: "Nimbooda", bpm: 128, energy: 0.92 },
      { title: "Dholi Taro Dhol Baaje", bpm: 132, energy: 0.95 },
      { title: "San Sanana", bpm: 114, energy: 0.82 },
      { title: "Ram Chahe Leela", bpm: 118, energy: 0.86 },
      { title: "Manwa Laage", bpm: 96, energy: 0.68 },
      { title: "Jabra Fan", bpm: 130, energy: 0.94 },
      { title: "Bhangra Ta Sajda", bpm: 128, energy: 0.92 },
      { title: "Ishq Tera Tadpave", bpm: 130, energy: 0.94 },
      { title: "Soni De Nakhre", bpm: 124, energy: 0.9 },
      { title: "Desi Beat", bpm: 126, energy: 0.9 },
      { title: "Hadippa", bpm: 128, energy: 0.92 },
      { title: "Maston Ka Jhund", bpm: 134, energy: 0.95, youtubeUrl: "https://www.youtube.com/watch?v=yWeVII7qF3A" }
    ])
  },
  {
    id: "fun-masti-party",
    name: "Fun, Masti & Party",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("party", [
      { title: "Bhootni Ke", bpm: 128, energy: 0.94, youtubeUrl: "https://www.youtube.com/watch?v=jkT3Fwcqwr0" },
      { title: "Aala Re Aala", bpm: 130, energy: 0.94 },
      { title: "Party All Night", bpm: 128, energy: 0.92 },
      { title: "Aaj Ki Party", bpm: 126, energy: 0.9 },
      { title: "Jalwa", bpm: 124, energy: 0.88 },
      { title: "Desi Girl", bpm: 126, energy: 0.9 },
      { title: "Radha", bpm: 124, energy: 0.88 },
      { title: "Ishq Wala Love", bpm: 94, energy: 0.64 },
      { title: "Dhanno", bpm: 126, energy: 0.9 },
      { title: "Ainvayi Lut Gaya", bpm: 126, energy: 0.92 },
      { title: "Lungi Dance", bpm: 132, energy: 0.94 },
      { title: "One Two Three Four", bpm: 130, energy: 0.94 },
      { title: "All Is Well", bpm: 118, energy: 0.84 },
      { title: "Zoobi Doobi", bpm: 108, energy: 0.74 },
      { title: "Masakali", bpm: 104, energy: 0.72 },
      { title: "Jhoom Barabar Jhoom", bpm: 126, energy: 0.92 },
      { title: "Jhoome Re", bpm: 122, energy: 0.86 },
      { title: "Aaja Aaja Dil Nichode", bpm: 126, energy: 0.9 },
      { title: "It's the Time to Disco", bpm: 128, energy: 0.92 },
      { title: "Jhoom Jhoom Ta Hoon Main", bpm: 124, energy: 0.88 }
    ])
  },
  {
    id: "top-15-vibe",
    name: "Top 15 Vibe",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("top15", [
      { title: "Ainvayi Ainvayi", bpm: 126, energy: 0.92 },
      { title: "Aahun Aahun", bpm: 124, energy: 0.9 },
      { title: "Malhari", bpm: 134, energy: 0.98 },
      { title: "Dhan Te Nan", bpm: 124, energy: 0.93 },
      { title: "Tattad Tattad", bpm: 130, energy: 0.93 },
      { title: "Dholi Taro Dhol Baaje", bpm: 132, energy: 0.95 },
      { title: "Kar Gayi Chull", bpm: 122, energy: 0.9 },
      { title: "Dhating Naach", bpm: 128, energy: 0.92 },
      { title: "Sauda Khara Khara", bpm: 128, energy: 0.94 },
      { title: "Zingaat", bpm: 136, energy: 0.96 },
      { title: "Morni Banke", bpm: 124, energy: 0.9 },
      { title: "Badtameez Dil", bpm: 132, energy: 0.94 },
      { title: "Aaja Nachle", bpm: 124, energy: 0.9 },
      { title: "Shubhaarambh", bpm: 122, energy: 0.88 },
      { title: "Kukkad", bpm: 126, energy: 0.9 }
    ])
  }
];
