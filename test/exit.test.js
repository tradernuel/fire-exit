import { describe, expect, it } from "vitest";
import {
  analyzeBag,
  daysToExit,
  dumpProceeds,
  exitPlan,
  hourlyVolatilityPct,
  impactPct,
  impliedDepthUsd,
  poolDepthUsd,
  riskFlags,
  riskScore,
  summarize,
} from "../lib/exit.js";
import { parseCloses, parseInfo, parsePools, parseTokensMulti } from "../lib/coingecko.js";
import { BONK, infoJson, jupiterQuote, multiJson, ohlcvJson, poolsJson } from "./fixtures.js";

describe("exit maths", () => {
  it("uses half of each pool's USD reserve as buy-side depth", () => {
    expect(poolDepthUsd([{ reserveUsd: 100_000 }, { reserveUsd: 50_000 }])).toBe(75_000);
  });

  it("matches the constant-product formula for a dump", () => {
    // $10K into $40K of depth: 10K * 40K / 50K = $8,000, minus 0.5% fee
    expect(dumpProceeds(10_000, 40_000)).toBeCloseTo(7_960, 6);
    expect(impactPct(10_000, 40_000)).toBeCloseTo(20, 6);
    expect(dumpProceeds(10_000, 0)).toBe(0);
  });

  it("recovers the depth implied by a quote", () => {
    const d = 40_000;
    const q = dumpProceeds(10_000, d);
    expect(impliedDepthUsd(10_000, q)).toBeCloseTo(d, 3);
    expect(impliedDepthUsd(100, 100)).toBe(Infinity);
  });

  it("splits an exit into chunks that keep impact near 2%", () => {
    const plan = exitPlan({ valueUsd: 10_000, depthUsd: 40_000, volume24hUsd: 240_000 });
    // max chunk = 0.02 * 40K / 0.98 = $816 -> 13 chunks of ~$769
    expect(plan.chunks).toBe(13);
    expect(impactPct(plan.chunkUsd, 40_000)).toBeLessThanOrEqual(2);
    // each chunk is 10% of hourly volume ($10K/h): ~0.77h apart
    expect(plan.spacingHours).toBeCloseTo(plan.chunkUsd / 1_000, 6);
    expect(plan.proceedsUsd).toBeGreaterThan(dumpProceeds(10_000, 40_000));
    expect(plan.feasible).toBe(true);
  });

  it("calls a plan infeasible when there is no volume", () => {
    const plan = exitPlan({ valueUsd: 10_000, depthUsd: 40_000, volume24hUsd: 0 });
    expect(plan.feasible).toBe(false);
  });

  it("days to exit at 10% of daily volume", () => {
    expect(daysToExit(5_000, 10_000)).toBe(5);
    expect(daysToExit(5_000, 0)).toBe(Infinity);
  });

  it("volatility from closes", () => {
    expect(hourlyVolatilityPct([1, 1, 1, 1])).toBe(0);
    expect(hourlyVolatilityPct([1])).toBeNull();
    expect(hourlyVolatilityPct([1, 1.1, 1, 1.1])).toBeGreaterThan(5);
  });
});

describe("risk flags", () => {
  it("flags authorities, thin liquidity, whale concentration and new pools", () => {
    const flags = riskFlags({
      info: { mintAuthority: true, freezeAuthority: false, top10Pct: 72, devPct: 8 },
      pools: [{ createdAt: new Date(Date.now() - 86400_000).toISOString() }],
      valueUsd: 2_000,
      depthUsd: 10_000,
      sells1h: 40,
      buys1h: 10,
    });
    const ids = flags.map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(["mint", "thin", "size", "holders", "dev", "new", "sells"]));
    expect(ids).not.toContain("freeze");
    expect(riskScore(flags, 30)).toBeGreaterThan(90);
  });

  it("stays quiet for a deep, old, distributed token", () => {
    const flags = riskFlags({
      info: { mintAuthority: false, freezeAuthority: false, top10Pct: 20 },
      pools: [{ createdAt: "2024-01-01T00:00:00Z" }],
      valueUsd: 500,
      depthUsd: 2_000_000,
      sells1h: 50,
      buys1h: 60,
    });
    expect(flags).toEqual([]);
  });
});

describe("Coingecko parsing (real response shapes)", () => {
  it("parses pools, info, multi and ohlcv", () => {
    const pools = parsePools(poolsJson);
    expect(pools[0]).toMatchObject({ dex: "meteora", reserveUsd: 207875.9205, buys1h: 182, sells1h: 184 });
    const info = parseInfo(infoJson);
    expect(info).toMatchObject({ mintAuthority: false, freezeAuthority: false, isHoneypot: null, top10Pct: 40.5676 });
    const multi = parseTokensMulti(multiJson);
    expect(multi[BONK].priceUsd).toBeCloseTo(0.000002168754924, 15);
    const closes = parseCloses(ohlcvJson);
    expect(closes[0]).toBeCloseTo(2.1877020944766873e-6, 15); // oldest first
  });

  it("analyzes a real BONK bag with a live Jupiter quote", () => {
    const multi = parseTokensMulti(multiJson)[BONK];
    const amount = Number(jupiterQuote.inAmount) / 1e5; // 10B BONK
    const outUsd = Number(jupiterQuote.outAmount) / 1e6; // USDC
    const bag = analyzeBag({
      mint: BONK,
      symbol: "Bonk",
      amount,
      priceUsd: multi.priceUsd,
      pools: parsePools(poolsJson),
      info: parseInfo(infoJson),
      closes: parseCloses(ohlcvJson),
      quote: { outUsd },
    });
    expect(bag.valueUsd).toBeCloseTo(21_687.5, 0);
    expect(bag.exitUsd).toBeCloseTo(21_572.2, 0);
    expect(bag.haircutPct).toBeLessThan(1); // BONK is liquid
    expect(bag.planBasis).toBe("jupiter");
    expect(summarize([bag]).airUsd).toBeCloseTo(bag.airUsd, 6);
  });
});

describe("live-data fixes", () => {
  it("treats mint authority on a listed (bridged/wrapped) token as a warning, not danger", () => {
    const listed = riskFlags({ info: { mintAuthority: true, coingeckoId: "weth" }, depthUsd: 1e7 });
    expect(listed.find((f) => f.id === "mint").level).toBe("warn");
    const unlisted = riskFlags({ info: { mintAuthority: true }, depthUsd: 1e7 });
    expect(unlisted.find((f) => f.id === "mint").level).toBe("danger");
  });
});
