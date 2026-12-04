// Coingecko onchain API client (server side only: the API key never reaches the browser).
// Docs: https://docs.coingecko.com/reference/onchain-network-tokens  (network id: solana)

const NETWORK = "solana";

export function coingeckoClient({ apiKey, plan = "pro", fetchImpl = fetch } = {}) {
  const base = plan === "demo" ? "https://api.coingecko.com/api/v3" : "https://pro-api.coingecko.com/api/v3";
  const header = plan === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key";

  async function get(path) {
    const res = await fetchImpl(`${base}${path}`, { headers: { accept: "application/json", [header]: apiKey } });
    if (res.status === 429) throw new Error("Coingecko rate limit hit. Try again in a minute.");
    if (!res.ok) throw new Error(`Coingecko ${path.split("?")[0]} failed: HTTP ${res.status}`);
    return res.json();
  }

  return {
    /** Prices and total liquidity for up to 30 tokens per call. */
    tokensMulti: (mints) => get(`/onchain/networks/${NETWORK}/tokens/multi/${mints.join(",")}`).then(parseTokensMulti),
    /** A token's top pools with reserves, volume and buy/sell counts. */
    tokenPools: (mint) => get(`/onchain/networks/${NETWORK}/tokens/${mint}/pools?page=1`).then(parsePools),
    /** Security and holder data: mint/freeze authority, top-10 share, honeypot. */
    tokenInfo: (mint) => get(`/onchain/networks/${NETWORK}/tokens/${mint}/info`).then(parseInfo),
    /** Hourly closes for volatility. */
    hourlyCloses: (pool, limit = 48) =>
      get(`/onchain/networks/${NETWORK}/pools/${pool}/ohlcv/hour?limit=${limit}`).then(parseCloses),
  };
}

const num = (v) => (v == null || v === "" ? NaN : Number(v));
const yesNo = (v) => (v === "yes" || v === true ? true : v === "no" || v === false ? false : null);

export function parseTokensMulti(json) {
  const out = {};
  for (const d of json?.data || []) {
    const a = d.attributes || {};
    out[a.address] = {
      mint: a.address,
      name: a.name,
      symbol: a.symbol,
      decimals: a.decimals,
      image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
      priceUsd: num(a.price_usd),
      totalReserveUsd: num(a.total_reserve_in_usd),
      volume24hUsd: num(a.volume_usd?.h24),
      marketCapUsd: num(a.market_cap_usd),
      fdvUsd: num(a.fdv_usd),
    };
  }
  return out;
}

export function parsePools(json) {
  return (json?.data || []).map((d) => {
    const a = d.attributes || {};
    const tx = a.transactions || {};
    return {
      address: a.address,
      name: a.name,
      dex: d.relationships?.dex?.data?.id || null,
      reserveUsd: num(a.reserve_in_usd) || 0,
      volume24hUsd: num(a.volume_usd?.h24) || 0,
      volume1hUsd: num(a.volume_usd?.h1) || 0,
      buys1h: tx.h1?.buys ?? null,
      sells1h: tx.h1?.sells ?? null,
      createdAt: a.pool_created_at || null,
      priceUsd: num(a.base_token_price_usd),
      baseTokenId: d.relationships?.base_token?.data?.id || null,
    };
  });
}

export function parseInfo(json) {
  const a = json?.data?.attributes || {};
  return {
    mintAuthority: yesNo(a.mint_authority),
    freezeAuthority: yesNo(a.freeze_authority),
    isHoneypot: yesNo(a.is_honeypot),
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    holders: num(a.holders?.count),
    devPct: num(a.developer_holding_percentage),
    gtScore: num(a.gt_score),
    image: a.image?.small || a.image_url || null,
    twitter: a.twitter_handle || null,
    coingeckoId: a.coingecko_coin_id || null,
    verified: a.gt_verified === true,
  };
}

export function parseCloses(json) {
  const list = json?.data?.attributes?.ohlcv_list || [];
  // Coingecko returns newest first: [timestamp, open, high, low, close, volume]
  return [...list].sort((a, b) => a[0] - b[0]).map((c) => Number(c[4]));
}
