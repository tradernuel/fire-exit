// Solana Action (Blink): an exit check for any token, with sell buttons, shareable on X.
//   GET  /api/actions/exit?mint=<token>                  -> card with liquidity, impact and risk
//   POST /api/actions/exit?mint=<token>&sell=safe|25|50   -> sell transaction for the signer
// Spec: https://solana.com/docs/advanced/actions

import { coingeckoClient } from "../../lib/coingecko.js";
import { dumpProceeds, poolDepthUsd, riskFlags, DEFAULTS } from "../../lib/exit.js";
import { readJson, query, send, serverConfig } from "../../lib/http.js";
import { buildSwapTx, quoteSellToUsdc } from "../../lib/jupiter.js";
import { getHoldings, isAddress } from "../../lib/solana.js";

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};
const fmt = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(0)}`);

export default async function handler(req, res) {
  if (req.method === "OPTIONS") return send(res, 200, {}, HEADERS);
  const { mint, sell } = query(req);
  if (!isAddress(mint)) return send(res, 400, { message: "Add ?mint=<token address>." }, HEADERS);
  const cfg = serverConfig();
  if (!cfg.cgKey) return send(res, 503, { message: "Fire Exit server has no Coingecko key." }, HEADERS);
  const cg = coingeckoClient({ apiKey: cfg.cgKey, plan: cfg.cgPlan });

  try {
    if (req.method === "GET") {
      const [tokens, pools, info] = await Promise.all([cg.tokensMulti([mint]), cg.tokenPools(mint), cg.tokenInfo(mint)]);
      const t = tokens[mint] || {};
      const depth = poolDepthUsd(pools);
      const cost = (v) => `${(100 - (dumpProceeds(v, depth) / v) * 100).toFixed(1)}%`;
      const flags = riskFlags({ info, pools, valueUsd: 0, depthUsd: depth });
      const base = new URL(req.url, `https://${req.headers.host}`);
      const href = (s) => `${base.pathname}?mint=${mint}&sell=${s}`;
      return send(
        res,
        200,
        {
          type: "action",
          icon: info.image || t.image || `https://${req.headers.host}/og.png`,
          title: `Fire Exit: ${t.symbol || "token"}`,
          description:
            `Buy-side liquidity ${fmt(depth)}. Selling $1K costs ${cost(1_000)}, $10K costs ${cost(10_000)}.` +
            (flags.length ? ` Risks: ${flags.map((f) => f.text).join(" ")}` : " No major risk flags.") +
            " Data: Coingecko.",
          label: "Sell",
          links: {
            actions: [
              { type: "transaction", label: "Sell a safe chunk", href: href("safe") },
              { type: "transaction", label: "Sell 25%", href: href("25") },
              { type: "transaction", label: "Sell 50%", href: href("50") },
            ],
          },
        },
        HEADERS
      );
    }

    if (req.method === "POST") {
      const { account } = await readJson(req);
      if (!isAddress(account)) return send(res, 400, { message: "Missing account." }, HEADERS);
      const holding = (await getHoldings(cfg.rpcUrl, account)).find((h) => h.mint === mint);
      if (!holding) return send(res, 400, { message: "This wallet holds none of this token." }, HEADERS);

      let raw = BigInt(holding.rawAmount);
      if (sell === "25" || sell === "50") raw = (raw * BigInt(sell)) / 100n;
      else {
        // Safe chunk: the size that keeps impact near 2%, from Coingecko pool depth.
        const [tokens, pools] = await Promise.all([cg.tokensMulti([mint]), cg.tokenPools(mint)]);
        const price = tokens[mint]?.priceUsd;
        const t = DEFAULTS.chunkImpactPct / 100;
        const chunkUsd = (t * poolDepthUsd(pools)) / (1 - t);
        if (price > 0) {
          const chunkRaw = BigInt(Math.floor((chunkUsd / price) * 10 ** holding.decimals));
          if (chunkRaw > 0n && chunkRaw < raw) raw = chunkRaw;
        }
      }
      const q = await quoteSellToUsdc(mint, raw.toString());
      if (!q) return send(res, 422, { message: "No route to sell this token right now." }, HEADERS);
      const transaction = await buildSwapTx(q.raw, account);
      return send(
        res,
        200,
        {
          type: "transaction",
          transaction,
          message: `Selling for about $${q.outUsd.toFixed(2)} USDC (impact ${q.priceImpactPct.toFixed(2)}%).`,
        },
        HEADERS
      );
    }
    return send(res, 405, { message: "Use GET or POST." }, HEADERS);
  } catch (e) {
    return send(res, 502, { message: e.message }, HEADERS);
  }
}
