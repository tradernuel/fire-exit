// Reads a wallet's token balances straight from Solana (classic SPL and Token-2022).

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const WSOL = "So11111111111111111111111111111111111111112";
/** Already-liquid assets: no exit problem, so they're left out of the report. */
export const SKIP = new Set([USDC, USDT, WSOL]);

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isAddress = (s) => typeof s === "string" && BASE58.test(s.trim());

async function rpc(rpcUrl, method, params, fetchImpl = fetch) {
  const res = await fetchImpl(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`Solana RPC ${method}: HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`Solana RPC ${method}: ${json.error.message}`);
  return json.result;
}

/** Non-zero token balances: [{ mint, amount, rawAmount, decimals }]. */
export async function getHoldings(rpcUrl, owner, fetchImpl = fetch) {
  const lists = await Promise.all(
    [TOKEN_PROGRAM, TOKEN_2022_PROGRAM].map((programId) =>
      rpc(rpcUrl, "getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }], fetchImpl)
    )
  );
  const byMint = new Map();
  for (const acc of lists.flatMap((r) => r?.value || [])) {
    const info = acc.account?.data?.parsed?.info;
    const amt = info?.tokenAmount;
    if (!info || !amt || amt.amount === "0") continue;
    const prev = byMint.get(info.mint);
    const raw = BigInt(amt.amount) + (prev ? BigInt(prev.rawAmount) : 0n);
    byMint.set(info.mint, {
      mint: info.mint,
      decimals: amt.decimals,
      rawAmount: raw.toString(),
      amount: Number(raw) / 10 ** amt.decimals,
    });
  }
  return [...byMint.values()];
}

/** Broadcast a wallet-signed transaction (base64) and return its signature. */
export async function sendSigned(rpcUrl, base64Tx, fetchImpl = fetch) {
  return rpc(rpcUrl, "sendTransaction", [base64Tx, { encoding: "base64", skipPreflight: false, maxRetries: 3 }], fetchImpl);
}
