// POST /api/sell  { mint, rawAmount, userPublicKey }
//   -> { transaction (base64, unsigned), quote: { outUsd, priceImpactPct, route } }
// POST /api/sell  { signedTransaction }
//   -> { signature }   (broadcast through the server's RPC, so no RPC key in the browser)

import { buildSwapTx, quoteSellToUsdc } from "../lib/jupiter.js";
import { readJson, send, serverConfig } from "../lib/http.js";
import { isAddress, sendSigned } from "../lib/solana.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." });
  try {
    const body = await readJson(req);

    if (body.signedTransaction) {
      const signature = await sendSigned(serverConfig().rpcUrl, body.signedTransaction);
      return send(res, 200, { signature });
    }

    const { mint, rawAmount, userPublicKey } = body;
    if (!isAddress(mint) || !isAddress(userPublicKey) || !/^\d+$/.test(String(rawAmount))) {
      return send(res, 400, { error: "Need mint, rawAmount and userPublicKey." });
    }
    const q = await quoteSellToUsdc(mint, rawAmount);
    if (!q) return send(res, 422, { error: "Jupiter found no route to sell this token right now." });
    const transaction = await buildSwapTx(q.raw, userPublicKey);
    return send(res, 200, { transaction, quote: { outUsd: q.outUsd, priceImpactPct: q.priceImpactPct, route: q.route } });
  } catch (e) {
    return send(res, 502, { error: e.message });
  }
}
