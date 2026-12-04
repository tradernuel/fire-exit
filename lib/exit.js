// Fire Exit: the maths behind "what is this bag really worth if I sell?"
// Pure functions only (no network), shared by the API and the web app, unit tested.
//
// Model: each pool is treated as a constant-product AMM whose quote side holds
// half of its USD reserve. Selling a bag worth V (at screen price) across pools
// split in proportion to their depth behaves like one pool with quote depth D:
//   proceeds = V * D / (D + V)          (before swap fees)
// Concentrated-liquidity pools (CLMM, DLMM) can be deeper or thinner near the
// price than this model says, so every estimate is checked against a live
// Jupiter quote, which is what you'd actually get.

export const DEFAULTS = {
  swapFeeBps: 50, // average pool fee assumed for the model (0.5%)
  chunkImpactPct: 2, // target price impact per chunk in the exit plan
  maxShareOfVolume: 0.1, // sell at most 10% of the token's normal hourly volume
  dustUsd: 5, // ignore bags worth less than this
};

/** Quote-side USD depth of a token's pools. */
export function poolDepthUsd(pools) {
  return pools.reduce((sum, p) => sum + Math.max(0, Number(p.reserveUsd) || 0) / 2, 0);
}

/** USD proceeds of selling `valueUsd` (at screen price) into quote depth `depthUsd` at once. */
export function dumpProceeds(valueUsd, depthUsd, swapFeeBps = DEFAULTS.swapFeeBps) {
  if (valueUsd <= 0) return 0;
  if (depthUsd <= 0) return 0;
  const gross = (valueUsd * depthUsd) / (depthUsd + valueUsd);
  return gross * (1 - swapFeeBps / 10_000);
}

/**
 * Depth implied by a real quote: the quote-side depth a constant-product pool
 * would need to pay `quotedUsd` for `valueUsd`. Lets the exit plan use what
 * Jupiter's router actually finds instead of the reserve-based guess.
 */
export function impliedDepthUsd(valueUsd, quotedUsd, swapFeeBps = DEFAULTS.swapFeeBps) {
  const g = quotedUsd / (1 - swapFeeBps / 10_000);
  if (!(valueUsd > 0) || !(g > 0)) return 0;
  if (g >= valueUsd) return Infinity; // no measurable impact at this size
  return (g * valueUsd) / (valueUsd - g);
}

/** Price impact (%) of selling `valueUsd` into `depthUsd`, before fees. */
export function impactPct(valueUsd, depthUsd) {
  if (depthUsd <= 0) return 100;
  return (valueUsd / (depthUsd + valueUsd)) * 100;
}

/**
 * Plan a staged exit: chunks small enough to keep impact near the target,
 * spaced so each chunk is a small share of the token's normal hourly volume.
 * Assumes the pools refill between chunks (arbitrage and organic buys), which is
 * why spacing matters; the plan says so in plain words in the UI.
 */
export function exitPlan({ valueUsd, depthUsd, volume24hUsd }, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  if (valueUsd <= 0 || depthUsd <= 0) {
    return { chunks: 0, chunkUsd: 0, spacingHours: 0, totalHours: 0, proceedsUsd: 0, feasible: false };
  }
  const t = o.chunkImpactPct / 100;
  const maxChunk = (t * depthUsd) / (1 - t); // impact(c) = c / (D + c) = t
  const chunks = Math.max(1, Math.ceil(valueUsd / maxChunk));
  const chunkUsd = valueUsd / chunks;
  const perChunk = dumpProceeds(chunkUsd, depthUsd, o.swapFeeBps);
  const proceedsUsd = perChunk * chunks;

  const hourlyVolume = Math.max(0, volume24hUsd || 0) / 24;
  const spacingHours = chunks === 1 ? 0 : hourlyVolume > 0 ? chunkUsd / (o.maxShareOfVolume * hourlyVolume) : Infinity;
  const totalHours = chunks === 1 ? 0 : spacingHours * (chunks - 1);

  return {
    chunks,
    chunkUsd,
    spacingHours,
    totalHours,
    proceedsUsd,
    feasible: Number.isFinite(totalHours) && totalHours <= 72,
  };
}

/** Days of normal trading your bag represents, if you sell at most 10% of volume. */
export function daysToExit(valueUsd, volume24hUsd, share = DEFAULTS.maxShareOfVolume) {
  if (!(volume24hUsd > 0)) return Infinity;
  return valueUsd / (share * volume24hUsd);
}

/** Hourly volatility (%) from hourly closes, as the standard deviation of log returns. */
export function hourlyVolatilityPct(closes) {
  const c = closes.filter((x) => x > 0);
  if (c.length < 3) return null;
  const r = [];
  for (let i = 1; i < c.length; i++) r.push(Math.log(c[i] / c[i - 1]));
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  const v = r.reduce((a, b) => a + (b - mean) ** 2, 0) / (r.length - 1);
  return Math.sqrt(v) * 100;
}

/**
 * Plain-language risk flags. Each has a level ("danger" | "warn") and a sentence.
 * Inputs come from Coingecko token info and pools; missing data is skipped, never guessed.
 */
export function riskFlags({ info = {}, pools = [], valueUsd = 0, depthUsd = 0, sells1h, buys1h }) {
  const flags = [];
  const add = (level, id, text) => flags.push({ level, id, text });

  if (info.mintAuthority === true) {
    // Bridged and wrapped majors (WETH, cbBTC...) keep a mint authority by design.
    if (info.coingeckoId) add("warn", "mint", "The issuer can mint more. Normal for bridged or wrapped tokens like this one.");
    else add("danger", "mint", "The creator can still mint more tokens.");
  }
  if (info.freezeAuthority === true) add("danger", "freeze", "The creator can freeze your tokens.");
  if (info.isHoneypot === true) add("danger", "honeypot", "Flagged as a honeypot: selling may be blocked.");
  if (depthUsd > 0 && depthUsd < 25_000) add("danger", "thin", `Only ${usd(depthUsd)} of buy-side liquidity in total.`);
  else if (depthUsd > 0 && depthUsd < 100_000) add("warn", "thin", `Thin liquidity: ${usd(depthUsd)} on the buy side.`);
  if (depthUsd > 0 && valueUsd / depthUsd > 0.05) {
    add("warn", "size", `Your bag is ${Math.round((valueUsd / depthUsd) * 100)}% of the buy-side liquidity.`);
  }
  if (Number.isFinite(info.top10Pct) && info.top10Pct >= 50) {
    add(info.top10Pct >= 70 ? "danger" : "warn", "holders", `Top 10 wallets hold ${Math.round(info.top10Pct)}% of supply.`);
  }
  if (Number.isFinite(info.devPct) && info.devPct >= 5) add("warn", "dev", `The developer still holds ${info.devPct.toFixed(1)}%.`);

  const oldest = pools.map((p) => Date.parse(p.createdAt)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  if (oldest && Date.now() - oldest < 3 * 86400_000) add("warn", "new", "Its oldest pool is under 3 days old.");

  if (Number.isFinite(sells1h) && Number.isFinite(buys1h) && sells1h + buys1h >= 20 && sells1h > buys1h * 1.5) {
    add("warn", "sells", `Sell pressure: ${sells1h} sells vs ${buys1h} buys in the last hour.`);
  }
  return flags;
}

/** 0 (calm) to 100 (get out): danger flags weigh 25, warnings 10, plus the haircut. */
export function riskScore(flags, haircutPct) {
  const f = flags.reduce((s, x) => s + (x.level === "danger" ? 25 : 10), 0);
  return Math.min(100, Math.round(f + Math.max(0, haircutPct) * 0.5));
}

/**
 * Put it together for one bag.
 * @param bag { mint, symbol, amount, priceUsd, pools, info, closes, quote }
 *   quote (optional): live Jupiter quote { outUsd, priceImpactPct }
 */
export function analyzeBag(bag, opts = {}) {
  const valueUsd = bag.amount * bag.priceUsd;
  const depthUsd = poolDepthUsd(bag.pools);
  const volume24hUsd = bag.pools.reduce((s, p) => s + (Number(p.volume24hUsd) || 0), 0);
  const modelUsd = dumpProceeds(valueUsd, depthUsd, opts.swapFeeBps);
  const quotedUsd = Number.isFinite(bag.quote?.outUsd) ? bag.quote.outUsd : null;
  const exitUsd = quotedUsd ?? modelUsd; // the live quote wins when we have it
  const haircutPct = valueUsd > 0 ? Math.max(0, (1 - exitUsd / valueUsd) * 100) : 0;
  // Plan on the depth Jupiter actually found when we have a quote, else the reserve model.
  const planDepth = quotedUsd != null ? impliedDepthUsd(valueUsd, quotedUsd, opts.swapFeeBps) : depthUsd;
  const plan = Number.isFinite(planDepth)
    ? exitPlan({ valueUsd, depthUsd: planDepth, volume24hUsd }, opts)
    : { chunks: 1, chunkUsd: valueUsd, spacingHours: 0, totalHours: 0, proceedsUsd: exitUsd, feasible: true };
  const top = [...bag.pools].sort((a, b) => b.reserveUsd - a.reserveUsd)[0];
  const flags = riskFlags({
    info: bag.info,
    pools: bag.pools,
    valueUsd,
    depthUsd,
    sells1h: top?.sells1h,
    buys1h: top?.buys1h,
  });

  return {
    mint: bag.mint,
    symbol: bag.symbol,
    name: bag.name,
    image: bag.image,
    amount: bag.amount,
    priceUsd: bag.priceUsd,
    valueUsd,
    depthUsd,
    volume24hUsd,
    poolCount: bag.pools.length,
    modelUsd,
    quotedUsd,
    exitUsd,
    airUsd: Math.max(0, valueUsd - exitUsd),
    haircutPct,
    modelGapPct: quotedUsd != null && modelUsd > 0 ? ((quotedUsd - modelUsd) / modelUsd) * 100 : null,
    daysToExit: daysToExit(valueUsd, volume24hUsd),
    volatilityPct: hourlyVolatilityPct(bag.closes || []),
    plan,
    planBasis: quotedUsd != null ? "jupiter" : "model",
    planSavingsUsd: Math.max(0, plan.proceedsUsd - exitUsd),
    flags,
    risk: riskScore(flags, haircutPct),
  };
}

/** Wallet totals. */
export function summarize(bags) {
  const screenUsd = bags.reduce((s, b) => s + b.valueUsd, 0);
  const exitUsd = bags.reduce((s, b) => s + b.exitUsd, 0);
  return {
    screenUsd,
    exitUsd,
    airUsd: Math.max(0, screenUsd - exitUsd),
    airPct: screenUsd > 0 ? Math.max(0, (1 - exitUsd / screenUsd) * 100) : 0,
    bags: bags.length,
  };
}

function usd(n) {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}
