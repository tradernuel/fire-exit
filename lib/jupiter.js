// Jupiter swap API: a live quote is what you'd actually get, so Fire Exit uses it to
// check its own estimate, and to build the sell transaction the user signs.
// Docs: https://dev.jup.ag/docs/swap

import { USDC } from "./solana.js";

const BASE = process.env.JUPITER_API || "https://lite-api.jup.ag/swap/v1";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Live quote to sell into USDC. Returns the quote, or { notTradable: true } when
 * Jupiter says the token can't be sold, or null when the quote couldn't be fetched
 * (rate limit, network), so a temporary failure is never shown as "unsellable".
 */
export async function quoteSellToUsdc(mint, rawAmount, { slippageBps = 300, fetchImpl = fetch, retries = 3 } = {}) {
  const url = `${BASE}/quote?inputMint=${mint}&outputMint=${USDC}&amount=${rawAmount}&slippageBps=${slippageBps}`;
  let res;
  for (let attempt = 0; attempt <= retries; attempt++) {
    res = await fetchImpl(url, { headers: { accept: "application/json" } });
    if (res.status !== 429 && res.status < 500) break;
    await sleep(800 * (attempt + 1));
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (err?.errorCode === "TOKEN_NOT_TRADABLE") return { notTradable: true };
    // No route for this size: the bag may simply be too big for the pools in one go.
    if (err?.errorCode === "NO_ROUTES_FOUND" || err?.errorCode === "COULD_NOT_FIND_ANY_ROUTE") return { noRoutes: true };
    return null;
  }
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
