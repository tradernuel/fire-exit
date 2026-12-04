// Analyze a whole wallet: Solana balances -> Coingecko prices, pools, security and
// volatility -> live Jupiter quote -> exit maths. Server side only.

import { analyzeBag, DEFAULTS, summarize } from "./exit.js";
import { getHoldings, SKIP } from "./solana.js";
import { quoteSellToUsdc } from "./jupiter.js";

const MAX_BAGS = 25;

/** Run async tasks with a small concurrency limit (keeps us under API rate limits). */
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function analyzeWallet({ owner, cg, rpcUrl, quote = quoteSellToUsdc }) {
  const holdings = (await getHoldings(rpcUrl, owner)).filter((h) => !SKIP.has(h.mint));

  // Prices for every held token, 30 per Coingecko call.
  const prices = {};
  for (let i = 0; i < holdings.length; i += 30) {
    Object.assign(prices, await cg.tokensMulti(holdings.slice(i, i + 30).map((h) => h.mint)));
  }

  const priced = [];
  let unpriced = 0;
  let dust = 0;
  for (const h of holdings) {
    const p = prices[h.mint];
    if (!p || !(p.priceUsd > 0)) {
      unpriced++;
      continue;
    }
    const value = h.amount * p.priceUsd;
    if (value < DEFAULTS.dustUsd) {
      dust++;
      continue;
    }
    priced.push({ ...h, ...p, value });
  }
  priced.sort((a, b) => b.value - a.value);
  const top = priced.slice(0, MAX_BAGS);

  const bags = await pool(top, 3, async (t) => {
    const [pools, info, q] = await Promise.all([
      cg.tokenPools(t.mint).catch(() => []),
      cg.tokenInfo(t.mint).catch(() => ({})),
      quote(t.mint, t.rawAmount).catch(() => null),
    ]);
    // No route for the whole bag? Try 5% of it: if that routes, the bag is just too big to sell at once.
    let tooBig = false;
    let unsellable = !!q?.notTradable;
    if (q?.noRoutes) {
      const small = await quote(t.mint, (BigInt(t.rawAmount) / 20n).toString()).catch(() => null);
      if (small && small.outUsd != null) tooBig = true;
      else unsellable = !!(small?.noRoutes || small?.notTradable);
    }
    const quoted = q && q.outUsd != null ? q : null;
    const ownPools = pools.filter((p) => !p.baseTokenId || p.baseTokenId === `solana_${t.mint}`);
    const topPool = [...ownPools].sort((a, b) => b.reserveUsd - a.reserveUsd)[0];
    const closes = topPool ? await cg.hourlyCloses(topPool.address).catch(() => []) : [];
    const result = analyzeBag({
      mint: t.mint,
      symbol: t.symbol,
      name: t.name,
      image: info.image || t.image,
      amount: t.amount,
      priceUsd: t.priceUsd,
      pools: ownPools.length ? ownPools : pools,
      info,
      closes,
      quote: quoted ? { outUsd: quoted.outUsd } : null,
    });
    if (unsellable) {
      result.flags.unshift({ level: "danger", id: "noroute", text: "Jupiter can't route a sale of this token right now. You may not be able to sell it at all." });
    } else if (tooBig) {
      result.flags.unshift({ level: "danger", id: "toobig", text: "Too big to sell in one go: Jupiter can't route the whole bag at once, only part of it." });
    }
    return {
      ...result,
      decimals: t.decimals,
      rawAmount: t.rawAmount,
      quoteImpactPct: quoted?.priceImpactPct ?? null,
      route: quoted?.route || [],
      noRoute: unsellable,
      tooBig,
      quoteUnavailable: !q,
      topPool: topPool ? { address: topPool.address, dex: topPool.dex, name: topPool.name } : null,
      gtScore: info.gtScore ?? null,
      holders: info.holders ?? null,
      top10Pct: info.top10Pct ?? null,
    };
  });

  bags.sort((a, b) => b.airUsd - a.airUsd);
  return {
    owner,
    asOf: new Date().toISOString(),
    summary: summarize(bags),
    bags,
    skipped: { dust, unpriced, beyondLimit: Math.max(0, priced.length - MAX_BAGS) },
    source: "live",
  };
}
