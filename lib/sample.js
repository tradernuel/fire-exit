// Sample wallet for demo mode (no API key, or ?demo=1). Every number is computed by the
// same exit maths from illustrative inputs; tokens other than BONK are made up.
// The UI labels this clearly as sample data.

import { analyzeBag, summarize } from "./exit.js";

const h = 3600_000;
const daysAgo = (d) => new Date(Date.now() - d * 86400_000).toISOString();
const walk = (n, start, drift, wobble) => {
  const out = [start];
  for (let i = 1; i < n; i++) out.push(out[i - 1] * (1 + drift + wobble * Math.sin(i * 1.7)));
  return out;
};

const inputs = [
  {
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    symbol: "BONK",
    name: "Bonk",
    amount: 2_400_000_000,
    priceUsd: 0.00000217,
    pools: [
      { reserveUsd: 1_420_000, volume24hUsd: 8_100_000, createdAt: "2023-01-01T00:00:00Z", buys1h: 182, sells1h: 184 },
    ],
    info: { mintAuthority: false, freezeAuthority: false, top10Pct: 40.6, devPct: 0 },
    closes: walk(48, 2.2e-6, 0, 0.006),
    quoteRatio: 0.996,
  },
  {
    mint: "SampLe1111111111111111111111111111111111111",
    symbol: "GRUMP",
    name: "Grumpy Otter (sample)",
    amount: 18_500_000,
    priceUsd: 0.00142,
    pools: [
      { reserveUsd: 61_000, volume24hUsd: 210_000, createdAt: daysAgo(2), buys1h: 31, sells1h: 77 },
      { reserveUsd: 9_000, volume24hUsd: 18_000, createdAt: daysAgo(1) },
    ],
    info: { mintAuthority: false, freezeAuthority: false, top10Pct: 63, devPct: 6.5 },
    closes: walk(48, 0.0021, -0.008, 0.04),
    quoteRatio: null, // filled from the model below with a CLMM-style gap
  },
  {
    mint: "SampLe2222222222222222222222222222222222222",
    symbol: "PIXEL",
    name: "Pixel Pope (sample)",
    amount: 940_000,
    priceUsd: 0.0089,
    pools: [{ reserveUsd: 412_000, volume24hUsd: 1_350_000, createdAt: daysAgo(40), buys1h: 120, sells1h: 98 }],
    info: { mintAuthority: false, freezeAuthority: false, top10Pct: 31 },
    closes: walk(48, 0.0086, 0.001, 0.02),
    quoteRatio: null,
  },
  {
    mint: "SampLe3333333333333333333333333333333333333",
    symbol: "SAUCE",
    name: "Hot Sauce Inu (sample)",
    amount: 52_000_000,
    priceUsd: 0.000061,
    pools: [{ reserveUsd: 7_800, volume24hUsd: 4_200, createdAt: daysAgo(9), buys1h: 2, sells1h: 5 }],
    info: { mintAuthority: true, freezeAuthority: false, top10Pct: 78 },
    closes: walk(48, 0.00009, -0.01, 0.05),
    quoteRatio: null,
  },
  {
    mint: "SampLe4444444444444444444444444444444444444",
    symbol: "WAGYU",
    name: "Wagyu Wif Hat (sample)",
    amount: 3_100_000,
    priceUsd: 0.00385,
    pools: [{ reserveUsd: 128_000, volume24hUsd: 96_000, createdAt: daysAgo(20), buys1h: 14, sells1h: 11 }],
    info: { mintAuthority: false, freezeAuthority: false, top10Pct: 44 },
    closes: walk(48, 0.0039, 0, 0.015),
    quoteRatio: null,
  },
];

export function sampleAnalysis() {
  const bags = inputs.map((t) => {
    const first = analyzeBag({ ...t, quote: null });
    // Stand-in for a live Jupiter quote: the model estimate nudged the way CLMM routing
    // usually moves it, so the "model vs quote" check has something to show.
    const outUsd = t.quoteRatio ? first.valueUsd * t.quoteRatio : first.modelUsd * 1.04;
    const bag = analyzeBag({ ...t, quote: { outUsd } });
    return { ...bag, decimals: 6, rawAmount: String(Math.round(t.amount * 1e6)), quoteImpactPct: null, route: ["sample"], noRoute: false, topPool: null, holders: null, top10Pct: t.info.top10Pct, gtScore: null };
  });
  bags.sort((a, b) => b.airUsd - a.airUsd);
  return {
    owner: "SampleWa11et111111111111111111111111111111",
    asOf: new Date(Math.floor(Date.now() / h) * h).toISOString(),
    summary: summarize(bags),
    bags,
    skipped: { dust: 7, unpriced: 2, beyondLimit: 0 },
    source: "sample",
  };
}
