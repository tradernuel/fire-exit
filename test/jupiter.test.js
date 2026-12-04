import { describe, expect, it, vi } from "vitest";
import { quoteSellToUsdc } from "../lib/jupiter.js";
import { jupiterQuote } from "./fixtures.js";

const resp = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

describe("Jupiter quotes", () => {
  it("retries a rate-limited quote instead of calling the token unsellable", async () => {
    const f = vi.fn().mockReturnValueOnce(resp(429, {})).mockReturnValueOnce(resp(200, jupiterQuote));
    const q = await quoteSellToUsdc("m", "1", { fetchImpl: f });
    expect(f).toHaveBeenCalledTimes(2);
    expect(q.outUsd).toBeCloseTo(21_572.2, 0);
  });

  it("marks a token Jupiter can't trade", async () => {
    const f = vi.fn(() => resp(400, { errorCode: "TOKEN_NOT_TRADABLE" }));
    expect(await quoteSellToUsdc("m", "1", { fetchImpl: f })).toEqual({ notTradable: true });
  });

  it("returns null (unknown) when quotes keep failing", async () => {
    const f = vi.fn(() => resp(429, {}));
    expect(await quoteSellToUsdc("m", "1", { fetchImpl: f, retries: 1 })).toBeNull();
  });
});

describe("no route for the full size", () => {
  it("reports noRoutes so the pipeline can test a smaller size", async () => {
    const f = vi.fn(() => resp(400, { errorCode: "NO_ROUTES_FOUND" }));
    expect(await quoteSellToUsdc("m", "1", { fetchImpl: f })).toEqual({ noRoutes: true });
  });
});
