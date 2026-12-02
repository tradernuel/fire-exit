export function usd(n, { exact = false } = {}) {
  if (!Number.isFinite(n)) return "–";
  if (!exact && Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (!exact && Math.abs(n) >= 1e5) return `$${Math.round(n / 1e3)}K`;
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 })}`;
}

export const pct = (n, d = 0) => (Number.isFinite(n) ? `${n.toFixed(d)}%` : "–");

export function duration(hours) {
  if (!Number.isFinite(hours)) return "no clean exit";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours.toFixed(hours < 10 ? 1 : 0)} h`;
  return `${(hours / 24).toFixed(1)} days`;
}

export const shortAddr = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "");

export function tokenAmount(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** Token prices span 10 orders of magnitude: keep 3 significant digits for tiny ones. */
export function price(n) {
  if (!Number.isFinite(n)) return "–";
  if (n >= 1) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `$${n.toPrecision(3)}`;
}
