import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";

// Serves the Vercel functions in /api during `npm run dev`, so one command runs everything.
function localApi() {
  return {
    name: "local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith("/api/")) return next();
        const route = new URL(req.url, "http://x").pathname.replace(/^\/api\//, "");
        const file = path.resolve("api", `${route}.js`);
        if (!fs.existsSync(file)) return next();
        try {
          const mod = await server.ssrLoadModule(file);
          await mod.default(req, res);
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Server-side keys (COINGECKO_API_KEY, SOLANA_RPC_URL) for the local API only; never bundled.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ""));
  return {
    plugins: [react(), localApi()],
    define: { global: "globalThis" },
    test: { include: ["test/**/*.test.js"] },
  };
});
