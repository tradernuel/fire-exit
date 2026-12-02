// Tiny helpers so the same handlers run on Vercel and in the local Vite dev server.

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body; // Vercel parsed it
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

export function query(req) {
  return Object.fromEntries(new URL(req.url, "http://x").searchParams);
}

export function serverConfig() {
  const env = process.env;
  return {
    cgKey: env.COINGECKO_API_KEY,
    cgPlan: env.COINGECKO_PLAN || "pro", // "pro" (Analyst and up) or "demo"
    rpcUrl: env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  };
}
