export async function searchYouTubeVideoId(query) {
  const q = encodeURIComponent(`${query} song`);
  const res = await fetch(`https://www.youtube.com/results?search_query=${q}`, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9"
    }
  });
  if (!res.ok) return null;
  const html = await res.text();
  const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
  return match ? match[1] : null;
}

export async function handler(event) {
  const q = event?.queryStringParameters?.q?.trim();
  if (!q) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Missing query parameter q" })
    };
  }

  try {
    const videoId = await searchYouTubeVideoId(q);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=86400"
      },
      body: JSON.stringify({ videoId })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: err?.message || "Search failed" })
    };
  }
}
