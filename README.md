# Fire Exit

**What are your Solana bags really worth?** Fire Exit checks every token in a wallet against real liquidity, tells you what you'd actually get if you sold now, and plans the safest way out.

Built for **Long Tail: a Coingecko API Hackathon on Solana** (Trading & Financial Markets track), 1–15 Dec 2026. New project: everything in this repo was built from 1 Dec onwards.

![Exit report](docs/report.png)

## The problem

A memecoin "worth" $26K on screen can fetch $15K when you sell, because the pools behind it are thin. Portfolio trackers multiply balance by price and call it value. Fire Exit prices every bag the way a seller meets it: through the pools.

## What it does

1. **Exit value for a whole wallet.** Paste any address or connect a wallet. Fire Exit shows the screen value, the exit value (what selling everything now pays), and the "air" between them.
2. **A risk card per token:** buy-side liquidity, how much of it your bag is, 24h volume, hourly volatility, mint and freeze authority, top-10 holder share, developer holding, pool age and live sell pressure, each in one plain sentence.
3. **A checked number.** Every estimate is compared with a live Jupiter quote for the exact bag, and the gap is shown ("the pool model said $14,931, Jupiter pays $15,529").
4. **The safest way out.** A staged exit: chunk size that keeps price impact near 2%, spacing that keeps each sale under 10% of normal hourly volume, total time, expected proceeds and how much more that is than dumping at once. When a clean exit would take too long, it says so and shows the cost of waiting (hourly volatility).
5. **Sell from the plan.** "Sell chunk 1" builds a Jupiter swap to USDC that you sign in your own wallet.
6. **A Blink for any token.** `/api/actions/exit?mint=<token>` is a Solana Action: post it on X and anyone sees the token's exit cost with "Sell a safe chunk / 25% / 50%" buttons.
7. **Share card.** "My bags: $54,951 on screen, $41,255 if I sold. 25% is air."

![Exit plan](docs/exit-plan.png)

## How Coingecko API is used

Coingecko onchain data drives every number on the page (Solana network id `solana`):

| Endpoint | Used for |
| --- | --- |
| `/onchain/networks/solana/tokens/multi/{addresses}` | Price for every held token (screen value), up to 30 per call; tokens with no price are reported as unpriced, never guessed |
| `/onchain/networks/solana/tokens/{address}/pools` | Each token's pools: `reserve_in_usd` (buy-side depth for the exit model), `volume_usd` (exit timing), `transactions.h1` buys and sells (sell pressure), `pool_created_at` (pool age), DEX |
| `/onchain/networks/solana/tokens/{address}/info` | Risk card: `mint_authority`, `freeze_authority`, `is_honeypot`, `holders.distribution_percentage.top_10`, `developer_holding_percentage`, token image |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | Hourly volatility of the main pool: the cost of waiting during a staged exit |

The exit model (`lib/exit.js`) treats each pool's quote side as half its USD reserve and sells across pools in proportion to depth (constant product: `proceeds = V·D / (D + V)`, minus ~0.5% fees). Concentrated-liquidity pools can differ from that, which is why each result is checked against a Jupiter quote, and the staged plan is calibrated to the depth that quote implies. Coingecko data is attributed in the footer and in the Blink description.

Calls per wallet: one `tokens/multi` per 30 tokens, then three per bag (pools, info, OHLCV) for the 25 largest bags. Results are cached for 60 seconds per address.

## How Solana is used

- **Onchain balances:** `getTokenAccountsByOwner` for both the SPL Token and Token-2022 programs (`lib/solana.js`), so Token-2022 memecoins are included.
- **Wallets:** Solana Wallet Adapter (Wallet Standard: Phantom, Solflare, Backpack and others).
- **Transactions:** "Sell chunk 1" gets a Jupiter swap transaction for the user's key, the user signs it in their wallet, and the server broadcasts it with `sendTransaction`. Fire Exit never holds funds or keys.
- **Solana Actions and Blinks:** `api/actions/exit.js` implements GET (exit card) and POST (sell transaction for the signer), with `actions.json` at the site root.

## Run it

Requirements: Node 20+.

```bash
npm install
cp .env.example .env      # add COINGECKO_API_KEY (the free hackathon Analyst key works)
npm run dev               # site and API on http://localhost:5173
npm test                  # 20 tests: exit maths, risk flags, Coingecko parsing, wallet pipeline
```

With no API key, the site still runs the **sample wallet** (clearly labelled, illustrative numbers computed by the same maths) so you can see every screen.

**Deploy:** push to GitHub and import into Vercel. The `api/` folder becomes serverless functions automatically. Set `COINGECKO_API_KEY`, `COINGECKO_PLAN` and `SOLANA_RPC_URL` in the Vercel project's environment variables. Keys stay server-side; none are shipped to the browser.

## Project layout

| Path | What it is |
| --- | --- |
| `lib/exit.js` | Exit maths: depth, dump proceeds, implied depth from a quote, staged plan, days to exit, volatility, risk flags and score |
| `lib/coingecko.js` | Coingecko onchain client and response parsers |
| `lib/solana.js` | Token balances (SPL and Token-2022) and transaction broadcast |
| `lib/jupiter.js` | Jupiter quote and swap transaction |
| `lib/analyze.js` | Whole-wallet pipeline |
| `lib/sample.js` | Sample wallet for demo mode |
| `api/analyze.js`, `api/sell.js`, `api/actions/exit.js` | Serverless endpoints |
| `src/` | React app |
| `test/` | Vitest tests, with fixtures trimmed from real Coingecko and Jupiter responses |

## Limits, stated plainly

- The pool model is an approximation; the Jupiter quote is the check, and both are shown.
- The staged plan assumes pools refill between chunks. In a falling market they may not.
- Only the 25 largest bags are analysed per wallet; the rest are listed as left out.
- Not financial advice. Every sale is signed by you.

![Mobile](docs/mobile.png)
