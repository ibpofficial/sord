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

function inferTrackVibes(playlistId, title = "", artist = "", bpm = 118, energy = 0.82, customVibes) {
  if (Array.isArray(customVibes) && customVibes.length > 0) {
    return customVibes;
  }
  const text = `${title} ${artist} ${playlistId}`.toLowerCase();
  const tags = new Set();

  if (playlistId === "haryanvi" || /dhanda|krish rao|vikram sarkar|bintu pabra|duryodhan|khasa|babbar|vkey|sumit parta|naveen|r maan/.test(text)) {
    tags.add("haryanvi");
    tags.add("attitude");
  }
  if (/drill|boom|burst|zigana|not guilty|no favours|wake up|mexico|system/.test(text)) {
    tags.add("pump-up");
    tags.add("heavy-bass");
  }
  if (/black ride|night|dark|swag|tashan|goat|case|clash|wavy|lemonade|badshah|aujla/.test(text) || playlistId === "swag") {
    tags.add("swag");
    tags.add("hiphop");
  }
  if (/bhangra|dhol|josh|singh|mauja|nagada|tunak|punjabi|diljit|guru|patiala|gabru/.test(text) || playlistId.startsWith("pj") || playlistId === "punjabi" || playlistId === "maxjosh") {
    tags.add("bhangra");
    tags.add("josh");
  }
  if (/wedding|baraat|maahi|chudiyan|thumakda|gallan|laachi|saj dhaj/.test(text) || playlistId === "wedding" || playlistId === "pjwedding") {
    tags.add("wedding");
    tags.add("dance");
  }
  if (/oldschool|sukhbir|rdb|mehndi|sadi gali|mundian|jogi|retro/.test(text) || playlistId === "pjoldschool") {
    tags.add("old-school");
    tags.add("desi-folk");
  }
  if (/challa|tainu|lover|mitti|softly|ishq|masakali|do you know|admirin|rani/.test(text) || energy < 0.76 || bpm < 108) {
    tags.add("soulful");
    tags.add("chill");
  }
  if (bpm >= 126 || energy >= 0.9) {
    tags.add("high-energy");
  } else if (energy >= 0.82) {
    tags.add("party");
  }

  if (tags.size === 0) {
    tags.add("desi-vibe");
    tags.add("cinematic");
  }
  return Array.from(tags).slice(0, 4);
}

function makeTracks(playlistId, items) {
  return items.map((item, idx) => {
    const title = typeof item === "string" ? item : item.title;
    const artist = typeof item === "string" ? "" : item.artist || "";
    const bpm = typeof item === "string" ? 118 : item.bpm || 118;
    const energy = typeof item === "string" ? 0.82 : item.energy ?? 0.82;
    const vibes = inferTrackVibes(
      playlistId,
      title,
      artist,
      bpm,
      energy,
      typeof item === "string" ? null : item.vibes
    );
    return {
      id: `${playlistId}-${idx + 1}`,
      title,
      artist,
      bpm,
      energy,
      vibe: vibes[0],
      vibes,
      youtubeUrl: typeof item === "string" ? "" : item.youtubeUrl || "",
      posterUrl: typeof item === "string" ? "" : item.posterUrl || ""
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
  },
  {
    id: "punjabi-josh-bhangra",
    name: "Punjabi Josh & Bhangra",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("pjbhangra", [
      { title: "Singh Is Kinng", artist: "Snoop Dogg, RDB", bpm: 128, energy: 0.94 },
      { title: "Singh Is Bliing", artist: "Raftaar, Manj Musik", bpm: 130, energy: 0.95 },
      { title: "Singh and Kaur", artist: "Diljit Dosanjh", bpm: 126, energy: 0.9 },
      { title: "Bhangra Pa Ta Sajna", artist: "Daler Mehndi", bpm: 132, energy: 0.94 },
      { title: "Tunak Tunak Tun", artist: "Daler Mehndi", bpm: 136, energy: 0.96 },
      { title: "Bolo Ta Ra Ra", artist: "Daler Mehndi", bpm: 134, energy: 0.95 },
      { title: "Ho Jayegi Balle Balle", artist: "Daler Mehndi", bpm: 132, energy: 0.94 },
      { title: "Rang De Basanti", artist: "Daler Mehndi", bpm: 130, energy: 0.95 },
      { title: "Ru Ba Ru", artist: "A.R. Rahman", bpm: 118, energy: 0.86 },
      { title: "Aaja Nachle", artist: "Sukhwinder Singh", bpm: 124, energy: 0.9 },
      { title: "Ainvayi Ainvayi", artist: "Band Baaja Baaraat", bpm: 126, energy: 0.92 },
      { title: "Jhoom Barabar Jhoom", artist: "Shankar Mahadevan", bpm: 126, energy: 0.92 },
      { title: "Dholna", artist: "RDB", bpm: 124, energy: 0.88 },
      { title: "Soni De Nakhre", artist: "Partner", bpm: 124, energy: 0.9 },
      { title: "Chak De Phatte", artist: "Khosla Ka Ghosla", bpm: 128, energy: 0.93 },
      { title: "Mauja Hi Mauja", artist: "Mika Singh", bpm: 128, energy: 0.92 },
      { title: "Nagada Nagada", artist: "Jab We Met", bpm: 132, energy: 0.96, youtubeUrl: "https://www.youtube.com/watch?v=mS9J-a5W1Xc" },
      { title: "Dance Pe Chance", artist: "Rab Ne Bana Di Jodi", bpm: 126, energy: 0.9 },
      { title: "Jogi Mahi", artist: "Bachna Ae Haseeno", bpm: 122, energy: 0.88 },
      { title: "Mauja Hi Mauja", artist: "Jab We Met", bpm: 128, energy: 0.92 }
    ])
  },
  {
    id: "punjabi-swag-attitude",
    name: "Punjabi Swag & Attitude",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("pjswag", [
      { title: "GOAT", artist: "Diljit Dosanjh", bpm: 108, energy: 0.86 },
      { title: "Born to Shine", artist: "Diljit Dosanjh", bpm: 110, energy: 0.88 },
      { title: "Clash", artist: "Diljit Dosanjh", bpm: 114, energy: 0.88 },
      { title: "G.O.A.T.", artist: "Diljit Dosanjh", bpm: 108, energy: 0.86 },
      { title: "Patiala Peg", artist: "Diljit Dosanjh", bpm: 126, energy: 0.92 },
      { title: "Do You Know", artist: "Diljit Dosanjh", bpm: 104, energy: 0.78 },
      { title: "5 Taara", artist: "Diljit Dosanjh", bpm: 124, energy: 0.9 },
      { title: "Raat Di Gedi", artist: "Diljit Dosanjh", bpm: 116, energy: 0.86 },
      { title: "Vibe", artist: "Diljit Dosanjh", bpm: 112, energy: 0.84 },
      { title: "Lemonade", artist: "Diljit Dosanjh", bpm: 110, energy: 0.84 },
      { title: "Case", artist: "Diljit Dosanjh", bpm: 118, energy: 0.88 },
      { title: "Proper Patola", artist: "Diljit Dosanjh", bpm: 116, energy: 0.86 },
      { title: "Kharku", artist: "Diljit Dosanjh", bpm: 122, energy: 0.9 },
      { title: "Sauda Khara Khara", artist: "Diljit Dosanjh", bpm: 128, energy: 0.94 },
      { title: "Lover", artist: "Diljit Dosanjh", bpm: 106, energy: 0.8 },
      { title: "Lalkara", artist: "Diljit Dosanjh", bpm: 120, energy: 0.9 },
      { title: "Kinni Kinni", artist: "Diljit Dosanjh", bpm: 114, energy: 0.86 },
      { title: "Hass Hass", artist: "Diljit Dosanjh", bpm: 112, energy: 0.84 },
      { title: "Tauba", artist: "Karan Aujla", bpm: 116, energy: 0.86 },
      { title: "Softly", artist: "Karan Aujla", bpm: 108, energy: 0.82 }
    ])
  },
  {
    id: "punjabi-wedding-dance-josh",
    name: "Punjabi Wedding & Dance Josh",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("pjwedding", [
      { title: "Laung Laachi", artist: "Mannat Noor", bpm: 106, energy: 0.78 },
      { title: "Nadiyon Paar", artist: "Roohi", bpm: 126, energy: 0.9 },
      { title: "Param Sundari", artist: "Shreya Ghoshal", bpm: 124, energy: 0.9 },
      { title: "Punjabban", artist: "Bad Newz", bpm: 128, energy: 0.92 },
      { title: "Tauba Tauba", artist: "Karan Aujla", bpm: 120, energy: 0.9 },
      { title: "Jee Ni Lagda", artist: "Karan Aujla", bpm: 112, energy: 0.84 },
      { title: "Winning Speech", artist: "Karan Aujla", bpm: 114, energy: 0.86 },
      { title: "Admirin' You", artist: "Karan Aujla", bpm: 110, energy: 0.82 },
      { title: "Don't Look", artist: "Karan Aujla", bpm: 112, energy: 0.84 },
      { title: "Wavy", artist: "Karan Aujla", bpm: 116, energy: 0.88 },
      { title: "Bachke Bachke", artist: "Karan Aujla", bpm: 114, energy: 0.86 },
      { title: "Na Na Na Na", artist: "Karan Aujla", bpm: 118, energy: 0.88 },
      { title: "Mexico", artist: "Karan Aujla", bpm: 116, energy: 0.88 },
      { title: "G.O.A.T.", artist: "Diljit Dosanjh", bpm: 108, energy: 0.86 },
      { title: "Kya Baat Ay", artist: "Hardy Sandhu", bpm: 112, energy: 0.84 },
      { title: "Naah", artist: "Hardy Sandhu", bpm: 108, energy: 0.82 },
      { title: "Backbone", artist: "Hardy Sandhu", bpm: 104, energy: 0.78 },
      { title: "Horn Blow", artist: "Ammy Virk", bpm: 120, energy: 0.88 },
      { title: "Jatt Da Muqabla", artist: "Ammy Virk", bpm: 118, energy: 0.88 },
      { title: "Teri Mitti", artist: "B Praak", bpm: 92, energy: 0.65 }
    ])
  },
  {
    id: "full-power-punjabi-party",
    name: "Full Power Punjabi Party",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("pjparty", [
      { title: "High Rated Gabru", artist: "Guru Randhawa", bpm: 110, energy: 0.86 },
      { title: "Suit Suit", artist: "Guru Randhawa", bpm: 112, energy: 0.84 },
      { title: "Lahore", artist: "Guru Randhawa", bpm: 108, energy: 0.82 },
      { title: "Ban Ja Rani", artist: "Guru Randhawa", bpm: 114, energy: 0.84 },
      { title: "Patola", artist: "Guru Randhawa", bpm: 114, energy: 0.86 },
      { title: "Made in India", artist: "Guru Randhawa", bpm: 112, energy: 0.84 },
      { title: "Raat Kamaal Hai", artist: "Guru Randhawa", bpm: 122, energy: 0.88 },
      { title: "Dance Meri Rani", artist: "Guru Randhawa", bpm: 120, energy: 0.88 },
      { title: "Fashion", artist: "Guru Randhawa", bpm: 116, energy: 0.86 },
      { title: "Ishare Tere", artist: "Guru Randhawa", bpm: 114, energy: 0.84 },
      { title: "Saturday Saturday", artist: "Badshah", bpm: 128, energy: 0.92 },
      { title: "Kar Gayi Chull", artist: "Badshah", bpm: 122, energy: 0.9 },
      { title: "DJ Waley Babu", artist: "Badshah", bpm: 124, energy: 0.9 },
      { title: "Abhi Toh Party Shuru Hui Hai", artist: "Badshah", bpm: 128, energy: 0.92 },
      { title: "Move Your Lakk", artist: "Badshah", bpm: 126, energy: 0.9 },
      { title: "Mercy", artist: "Badshah", bpm: 118, energy: 0.86 },
      { title: "Genda Phool", artist: "Badshah", bpm: 120, energy: 0.88 },
      { title: "Jugnu", artist: "Badshah", bpm: 116, energy: 0.86 },
      { title: "Buzz", artist: "Aastha Gill", bpm: 112, energy: 0.84 },
      { title: "Naagin", artist: "Aastha Gill", bpm: 124, energy: 0.9 }
    ])
  },
  {
    id: "old-school-punjabi-josh",
    name: "Old-School Punjabi Josh",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("pjoldschool", [
      { title: "Jind Mahi", artist: "Sukhbir", bpm: 126, energy: 0.9 },
      { title: "Ishq Tera Tadpave", artist: "Sukhbir", bpm: 130, energy: 0.94 },
      { title: "Sauda Khara Khara", artist: "Sukhbir", bpm: 128, energy: 0.94 },
      { title: "Oh Ho Ho Ho", artist: "Sukhbir", bpm: 130, energy: 0.94 },
      { title: "Gal Ban Gayee", artist: "Sukhbir", bpm: 126, energy: 0.9 },
      { title: "Koi Kahe Kehta Rahe", artist: "Shankar Mahadevan", bpm: 128, energy: 0.92 },
      { title: "Sadi Gali", artist: "Lehmber Hussainpuri", bpm: 128, energy: 0.93 },
      { title: "Dhol Jageero Da", artist: "Panjabi MC", bpm: 130, energy: 0.94 },
      { title: "Mundian To Bach Ke", artist: "Panjabi MC", bpm: 126, energy: 0.92 },
      { title: "Jogi", artist: "Panjabi MC", bpm: 124, energy: 0.9 },
      { title: "Bolo Tara Ra Ra", artist: "Daler Mehndi", bpm: 134, energy: 0.95 },
      { title: "Aaja Soniye", artist: "RDB", bpm: 124, energy: 0.88 },
      { title: "Aloo Chaat", artist: "RDB", bpm: 126, energy: 0.9 },
      { title: "Rafta Rafta", artist: "RDB", bpm: 122, energy: 0.88 },
      { title: "Aaja Mahi", artist: "RDB", bpm: 124, energy: 0.88 },
      { title: "Shera Di Kaum", artist: "RDB", bpm: 128, energy: 0.92 },
      { title: "Tainu Leke", artist: "Salaam-e-Ishq", bpm: 92, energy: 0.64, youtubeUrl: "https://www.youtube.com/watch?v=Cu3QpWEfqgg" },
      { title: "Ishq Di Gali Vich", artist: "No Entry", bpm: 124, energy: 0.88 },
      { title: "Aahun Aahun", artist: "Love Aaj Kal", bpm: 124, energy: 0.9 },
      { title: "Challa", artist: "Jab Tak Hai Jaan", bpm: 98, energy: 0.65, youtubeUrl: "https://www.youtube.com/watch?v=l4EuF-mR-KY&list=RDl4EuF-mR-KY&start_radio=1" }
    ])
  },
  {
    id: "top-15-maximum-josh",
    name: "Top 15 — Maximum Josh",
    poster: DEFAULT_POSTER,
    accentHex: "#e5a93c",
    tracks: makeTracks("maxjosh", [
      { title: "Singh Is Kinng", artist: "Snoop Dogg, RDB", bpm: 128, energy: 0.94 },
      { title: "Rang De Basanti", artist: "Daler Mehndi", bpm: 130, energy: 0.95 },
      { title: "Mauja Hi Mauja", artist: "Mika Singh", bpm: 128, energy: 0.92 },
      { title: "Aahun Aahun", artist: "Love Aaj Kal", bpm: 124, energy: 0.9 },
      { title: "Tunak Tunak Tun", artist: "Daler Mehndi", bpm: 136, energy: 0.96 },
      { title: "Ishq Tera Tadpave", artist: "Sukhbir", bpm: 130, energy: 0.94 },
      { title: "Sauda Khara Khara", artist: "Sukhbir", bpm: 128, energy: 0.94 },
      { title: "Mundian To Bach Ke", artist: "Panjabi MC", bpm: 126, energy: 0.92 },
      { title: "Oh Ho Ho Ho", artist: "Sukhbir", bpm: 130, energy: 0.94 },
      { title: "Chak De Phatte", artist: "Khosla Ka Ghosla", bpm: 128, energy: 0.93 },
      { title: "Bolo Ta Ra Ra", artist: "Daler Mehndi", bpm: 134, energy: 0.95 },
      { title: "5 Taara", artist: "Diljit Dosanjh", bpm: 124, energy: 0.9 },
      { title: "Patiala Peg", artist: "Diljit Dosanjh", bpm: 126, energy: 0.92 },
      { title: "Sadi Gali", artist: "Lehmber Hussainpuri", bpm: 128, energy: 0.93 },
      { title: "Singh Is Bliing", artist: "Raftaar, Manj Musik", bpm: 130, energy: 0.95 }
    ])
  },
  {
    id: "haryanvi-pump-up",
    name: "Haryanvi Pump Up",
    poster: DEFAULT_POSTER,
    accentHex: "#ff5c1b",
    tracks: makeTracks("haryanvi", [
      { title: "Not Guilty", artist: "Dhanda Nyoliwala", bpm: 128, energy: 0.94 },
      { title: "Zigana", artist: "Dhanda Nyoliwala", bpm: 126, energy: 0.92 },
      { title: "Tough", artist: "Krish Rao", bpm: 124, energy: 0.91 },
      { title: "Naam Chale", artist: "Vikram Sarkar", bpm: 128, energy: 0.93 },
      { title: "80 Lakh", artist: "D Naveen", bpm: 124, energy: 0.9 },
      { title: "Thaat", artist: "Babbar", bpm: 126, energy: 0.91 },
      { title: "Rao Sahab Drill", artist: "Vkey, SDEE", bpm: 136, energy: 0.96 },
      { title: "Scene", artist: "Vikram Sarkar", bpm: 124, energy: 0.9 },
      { title: "Snap", artist: "Sumit Parta", bpm: 126, energy: 0.92 },
      { title: "Full Set", artist: "Dhanda Nyoliwala", bpm: 128, energy: 0.94 },
      { title: "System Pe System", artist: "R Maan", bpm: 130, energy: 0.94 },
      { title: "Old Money", artist: "Khasa Aala Chahar", bpm: 122, energy: 0.89 },
      { title: "Financer", artist: "Bintu Pabra", bpm: 124, energy: 0.91 },
      { title: "Burst Mode", artist: "Bintu Pabra", bpm: 132, energy: 0.95 },
      { title: "Filam", artist: "Duryodhan Rana", bpm: 126, energy: 0.93 },
      { title: "No Favours", artist: "Dhanda Nyoliwala", bpm: 130, energy: 0.95 },
      { title: "Boom Shaka", artist: "KR$NA, Dhanda Nyoliwala", bpm: 134, energy: 0.96 },
      { title: "Maruti", artist: "Dhanda Nyoliwala", bpm: 128, energy: 0.93 },
      { title: "Wake Up", artist: "Krish Rao", bpm: 132, energy: 0.95 },
      { title: "Bhid Mat", artist: "Duryodhan Rana", bpm: 126, energy: 0.92 },
      { title: "Black Ride", artist: "Dhanda Nyoliwala", bpm: 120, energy: 0.91 },
      { title: "Mexico", artist: "Krish Rao", bpm: 130, energy: 0.94 }
    ])
  }
];
