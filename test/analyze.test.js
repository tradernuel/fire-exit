import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeWallet } from "../lib/analyze.js";
import { coingeckoClient } from "../lib/coingecko.js";
import { sampleAnalysis } from "../lib/sample.js";
import { BONK, infoJson, jupiterQuote, multiJson, ohlcvJson, poolsJson } from "./fixtures.js";

const OWNER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const DUST = "Dust111111111111111111111111111111111111111";

function fakeFetch(url, opts = {}) {
  const ok = (j) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j) });
  if (url === "https://rpc.test") {
    const body = JSON.parse(opts.body);
    const isClassic = body.params[1].programId.startsWith("Tokenkeg");
    const acct = (mint, amount, decimals) => ({
      account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals } } } } },
    });
    return ok({
      result: {
        value: isClassic
          ? [acct(BONK, "1000000000000000", 5), acct(DUST, "5", 6), acct("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "1000000", 6)]
          : [],
      },
    });
  }
  if (url.includes("/tokens/multi/")) return ok(multiJson);
  if (url.endsWith("/pools?page=1")) return ok(poolsJson);
  if (url.endsWith("/info")) return ok(infoJson);
  if (url.includes("/ohlcv/hour")) return ok(ohlcvJson);
  if (url.includes("/quote?")) return ok(jupiterQuote);
  return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
}

afterEach(() => vi.unstubAllGlobals());

describe("analyzeWallet pipeline", () => {
  it("reads balances, skips stables and unpriced dust, and reports BONK", async () => {
    vi.stubGlobal("fetch", vi.fn(fakeFetch));
    const cg = coingeckoClient({ apiKey: "test", fetchImpl: fakeFetch });
    const r = await analyzeWallet({ owner: OWNER, cg, rpcUrl: "https://rpc.test" });

    expect(r.bags).toHaveLength(1);
    expect(r.skipped.unpriced).toBe(1); // DUST has no Coingecko price
    const b = r.bags[0];
    expect(b.symbol).toBe("Bonk");
    expect(b.valueUsd).toBeCloseTo(21_687.5, 0);
    expect(b.quotedUsd).toBeCloseTo(21_572.2, 0);
    expect(b.topPool.dex).toBe("meteora");
    expect(r.summary.airPct).toBeLessThan(1);

    const urls = fetch.mock.calls.map((c) => c[0]);
    expect(urls.some((u) => u.includes("lite-api.jup.ag/swap/v1/quote"))).toBe(true);
  });

  it("sends the Coingecko key in the pro header", async () => {
    const f = vi.fn(fakeFetch);
    await coingeckoClient({ apiKey: "k123", fetchImpl: f }).tokenInfo(BONK);
    expect(f.mock.calls[0][0]).toMatch(/^https:\/\/pro-api\.coingecko\.com\/api\/v3\/onchain\/networks\/solana\/tokens\//);
    expect(f.mock.calls[0][1].headers["x-cg-pro-api-key"]).toBe("k123");
  });
});

describe("sample wallet", () => {
  it("is internally consistent", () => {
    const s = sampleAnalysis();
    expect(s.source).toBe("sample");
    const sum = s.bags.reduce((a, b) => a + b.valueUsd, 0);
    expect(s.summary.screenUsd).toBeCloseTo(sum, 6);
    for (const b of s.bags) expect(b.exitUsd).toBeLessThanOrEqual(b.valueUsd + 1e-6);
  });
});

describe("bags too big to route at once", () => {
  it("flags 'too big' when the full bag has no route but 5% does", async () => {
    vi.stubGlobal("fetch", vi.fn(fakeFetch));
    const cg = coingeckoClient({ apiKey: "test", fetchImpl: fakeFetch });
    const quote = vi.fn(async (mint, raw) => (raw === "1000000000000000" ? { noRoutes: true } : { outUsd: 1000, route: ["x"] }));
    const r = await analyzeWallet({ owner: OWNER, cg, rpcUrl: "https://rpc.test", quote });
    const b = r.bags[0];
    expect(b.tooBig).toBe(true);
    expect(b.flags[0].id).toBe("toobig");
    expect(b.quotedUsd).toBeNull(); // falls back to the pool model
  });
});
