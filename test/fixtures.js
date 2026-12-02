// Trimmed real responses from the Coingecko onchain API (same schema as GeckoTerminal),
// captured 2 Dec 2026 for BONK, plus a Jupiter quote. Used only by tests.

export const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

export const poolsJson = {
  data: [
    {
      id: "solana_31p1hptjhFo6ZD8oBqkfutNXQKGGPyi7YcEAfsyKW777",
      type: "pool",
      attributes: {
        base_token_price_usd: "0.000002168754924",
        address: "31p1hptjhFo6ZD8oBqkfutNXQKGGPyi7YcEAfsyKW777",
        name: "Bonk / USDC",
        pool_created_at: "2026-05-01T01:08:20Z",
        transactions: { h1: { buys: 182, sells: 184, buyers: 104, sellers: 117 } },
        volume_usd: { h1: "26938.4812842983", h24: "2697039.94533741" },
        reserve_in_usd: "207875.9205",
      },
      relationships: {
        base_token: { data: { id: `solana_DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`, type: "token" } },
        quote_token: { data: { id: "solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", type: "token" } },
        dex: { data: { id: "meteora", type: "dex" } },
      },
    },
  ],
};

export const infoJson = {
  data: {
    attributes: {
      address: BONK,
      name: "Bonk",
      symbol: "Bonk",
      decimals: 5,
      image: { small: "https://coin-images.coingecko.com/coins/images/28600/small/bonk.jpg?1696527587" },
      gt_score: 61.99613636363637,
      holders: { count: 1021337, distribution_percentage: { top_10: "40.5676", "11_20": "9.7863", "21_40": "11.7119", rest: "37.9342" } },
      mint_authority: "no",
      freeze_authority: "no",
      is_honeypot: "unknown",
      developer_holding_percentage: "0.0",
      twitter_handle: "bonk_inu",
    },
  },
};

export const multiJson = {
  data: [
    {
      attributes: {
        address: BONK,
        name: "Bonk",
        symbol: "Bonk",
        decimals: 5,
        image_url: "https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587",
        price_usd: "0.000002168754924",
        total_reserve_in_usd: "1419882.378",
        volume_usd: { h24: "8122698.69599793" },
        market_cap_usd: "190837993.261097",
        fdv_usd: "190837993.304729",
      },
    },
  ],
};

export const ohlcvJson = {
  data: {
    attributes: {
      ohlcv_list: [
        [1796227200, 2.160007505828355e-6, 2.188034607870664e-6, 2.143806703584727e-6, 2.170812909990386e-6, 26465.9],
        [1796223600, 2.1877020944766873e-6, 2.1879859525497196e-6, 2.142233446898852e-6, 2.160007505828355e-6, 9403.7],
        [1796220000, 2.1791275105846646e-6, 2.2050730250729886e-6, 2.158949844102973e-6, 2.1877020944766873e-6, 8114.0],
      ],
    },
  },
};

// Jupiter lite-api quote: sell 10B BONK (~$21.7K) for USDC
export const jupiterQuote = {
  inputMint: BONK,
  inAmount: "1000000000000000",
  outputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  outAmount: "21572216286",
  priceImpactPct: "0.0040464745859308026140261171",
};
