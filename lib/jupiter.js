// Jupiter swap API: a live quote is what you'd actually get, so Fire Exit uses it to
// check its own estimate, and to build the sell transaction the user signs.
// Docs: https://dev.jup.ag/docs/swap

import { USDC } from "./solana.js";

const BASE = process.env.JUPITER_API || "https://lite-api.jup.ag/swap/v1";

export async function quoteSellToUsdc(mint, rawAmount, { slippageBps = 300, fetchImpl = fetch } = {}) {
  const url = `${BASE}/quote?inputMint=${mint}&outputMint=${USDC}&amount=${rawAmount}&slippageBps=${slippageBps}`;
  const res = await fetchImpl(url, { headers: { accept: "application/json" } });
  if (!res.ok) return null; // no route: the token may be unsellable right now
  const q = await res.json();
  if (!q?.outAmount) return null;
  return {
    raw: q,
    outUsd: Number(q.outAmount) / 1e6,
    priceImpactPct: Number(q.priceImpactPct) * 100,
    route: (q.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean),
  };
}

/** Serialized (base64) swap transaction for the user to sign. */
export async function buildSwapTx(quoteResponse, userPublicKey, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${BASE}/swap`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quoteResponse,
      userPublicKey,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: "auto",
    }),
  });
  if (!res.ok) throw new Error(`Jupiter swap: HTTP ${res.status}`);
  const json = await res.json();
  if (!json.swapTransaction) throw new Error("Jupiter returned no transaction.");
  return json.swapTransaction;
}
