import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { searchYouTubeVideoId } from "./netlify/functions/yt-search.js";

function ytSearchDevPlugin() {
  return {
    name: "yt-search-dev-middleware",
    configureServer(server) {
      server.middlewares.use("/.netlify/functions/yt-search", async (req, res) => {
        try {
          const url = new URL(req.url, "http://localhost");
          const q = url.searchParams.get("q")?.trim();
          if (!q) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Missing q" }));
            return;
          }
          const videoId = await searchYouTubeVideoId(q);
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ videoId }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: err?.message || "Search failed" }));
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), ytSearchDevPlugin()]
});
