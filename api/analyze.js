// GET /api/analyze?address=<wallet>   -> exit report for a Solana wallet
// GET /api/analyze?demo=1             -> sample report (no API key needed)

import { analyzeWallet } from "../lib/analyze.js";
import { coingeckoClient } from "../lib/coingecko.js";
import { query, send, serverConfig } from "../lib/http.js";
import { sampleAnalysis } from "../lib/sample.js";
import { isAddress } from "../lib/solana.js";

const cache = new Map(); // address -> { at, data }, 60s

export default async function handler(req, res) {
  const { address, demo } = query(req);
  const cfg = serverConfig();

  if (demo === "1" || (!cfg.cgKey && !address)) return send(res, 200, sampleAnalysis());
  if (!isAddress(address)) return send(res, 400, { error: "That doesn't look like a Solana wallet address." });
  if (!cfg.cgKey) return send(res, 503, { error: "Server has no Coingecko API key yet. Try the sample wallet." });

  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < 60_000) return send(res, 200, hit.data);

  try {
    const cg = coingeckoClient({ apiKey: cfg.cgKey, plan: cfg.cgPlan });
    const data = await analyzeWallet({ owner: address, cg, rpcUrl: cfg.rpcUrl });
    cache.set(address, { at: Date.now(), data });
    return send(res, 200, data);
  } catch (e) {
    return send(res, 502, { error: e.message });
  }
}
