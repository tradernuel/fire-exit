import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { duration, pct, price, tokenAmount, usd } from "../format";

export default function BagDetail({ bag, canSell, onClose, notify }) {
  const { publicKey, signTransaction } = useWallet();
  const [busy, setBusy] = useState(false);
  const panel = useRef(null);
  const p = bag.plan;

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // First chunk in raw token units: the same share of the bag as chunkUsd / valueUsd.
  const chunkRaw =
    p.chunks <= 1
      ? bag.rawAmount
      : ((BigInt(bag.rawAmount) * BigInt(Math.floor((p.chunkUsd / bag.valueUsd) * 1e6))) / 1_000_000n).toString();

  async function sellChunk() {
    setBusy(true);
    try {
      if (!publicKey || !signTransaction) throw new Error("Connect a wallet that can sign transactions.");
      const built = await post({ mint: bag.mint, rawAmount: chunkRaw, userPublicKey: publicKey.toBase58() });
      const tx = VersionedTransaction.deserialize(Buffer.from(built.transaction, "base64"));
      const signed = await signTransaction(tx);
      const { signature } = await post({ signedTransaction: Buffer.from(signed.serialize()).toString("base64") });
      notify(`Sale sent: about ${usd(built.quote.outUsd, { exact: true })} USDC.`, `https://solscan.io/tx/${signature}`);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }

  const blink = `${window.location.origin}/api/actions/exit?mint=${bag.mint}`;
  const steps = Math.min(p.chunks, 3);

  return (
    <div className="backdrop" onClick={onClose}>
      <aside className="panel" role="dialog" aria-modal="true" aria-labelledby="bag-title" tabIndex={-1} ref={panel} onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <div className="tok">
            {bag.image && <img src={bag.image} alt="" width="40" height="40" />}
            <div>
              <h2 id="bag-title">{bag.symbol}</h2>
              <p className="muted">
                {tokenAmount(bag.amount)} tokens at {price(bag.priceUsd)}
              </p>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <dl className="facts">
          <Fact label="On screen" value={usd(bag.valueUsd, { exact: true })} />
          <Fact label="If you sell it all now" value={usd(bag.exitUsd, { exact: true })} strong />
          <Fact label="Air" value={`${usd(bag.airUsd, { exact: true })} (${pct(bag.haircutPct, 1)})`} alarm={bag.haircutPct >= 8} />
          <Fact label="Buy-side liquidity" value={`${usd(bag.depthUsd)} across ${bag.poolCount} pool${bag.poolCount === 1 ? "" : "s"}`} />
          <Fact label="24h volume" value={usd(bag.volume24hUsd)} />
          <Fact label="Price swings" value={bag.volatilityPct != null ? `about ${pct(bag.volatilityPct, 1)} an hour` : "–"} />
        </dl>

        <p className="check">
          {bag.route?.[0] === "sample" ? (
            <>
              Sample data. In a real report this line compares the pool model ({usd(bag.modelUsd, { exact: true })} here) with a live Jupiter
              quote for your exact bag.
            </>
          ) : bag.quotedUsd != null && bag.modelGapPct != null ? (
            <>
              Checked against a live Jupiter quote{bag.route?.length ? ` (${[...new Set(bag.route)].slice(0, 3).join(", ")})` : ""}: the pool model
              said {usd(bag.modelUsd, { exact: true })}, Jupiter pays {usd(bag.quotedUsd, { exact: true })} ({bag.modelGapPct >= 0 ? "+" : ""}
              {pct(bag.modelGapPct, 1)}).
            </>
          ) : bag.tooBig ? (
            <>Jupiter can't route the whole bag in one sale, only smaller pieces, so the number above is the pool model. Selling in chunks is the only way out.</>
          ) : bag.noRoute ? (
            <>Jupiter found no route to sell this token right now. The number above is the pool model only.</>
          ) : bag.quoteUnavailable ? (
            <>Couldn't get a live Jupiter quote this time, so this uses the pool model. Check again in a minute.</>
          ) : (
            <>Estimated from pool reserves. Data provided by <a href="https://www.coingecko.com/en/api?utm_source=fire-exit&utm_medium=referral" target="_blank" rel="noreferrer">CoinGecko</a>.</>
          )}
        </p>

        <section className="route">
          <h3>Safest way out</h3>
          {p.chunks <= 1 ? (
            <p>The pools are deep enough to sell all of it in one go with about 2% price impact or less.</p>
          ) : p.feasible ? (
            <>
              <p>
                Sell in <strong>{p.chunks} chunks</strong> of about {usd(p.chunkUsd)}, one every {duration(p.spacingHours)}. That's{" "}
                {duration(p.totalHours)} in total, for about {usd(p.proceedsUsd)}:{" "}
                <strong>{usd(bag.planSavingsUsd)} more</strong> than selling at once.
              </p>
              <ol className="steps">
                {Array.from({ length: steps }, (_, i) => (
                  <li key={i}>
                    {i === 0 ? "Now" : `In ${duration(p.spacingHours * i)}`}: sell about {usd(p.chunkUsd)}
                  </li>
                ))}
                {p.chunks > steps && <li className="muted">…and {p.chunks - steps} more on the same rhythm</li>}
              </ol>
            </>
          ) : (
            <p>
              <strong>No clean exit.</strong> At today's volume, a careful exit takes {duration(p.totalHours)}. Waiting that long has its own
              risk: the price moves {bag.volatilityPct != null ? `about ${pct(bag.volatilityPct, 1)} an hour` : "a lot"}. Selling the first chunk
              now and reassessing is often the least-bad option.
            </p>
          )}
          <p className="fine">
            Assumes pools refill between chunks and each sale stays under 10% of normal hourly volume. Swap fees of about 0.5% included.
          </p>
        </section>

        {bag.flags.length > 0 && (
          <section className="risks">
            <h3>Risks</h3>
            <ul>
              {bag.flags.map((f) => (
                <li key={f.id} className={f.level === "danger" ? "risk-alarm" : "risk-hazard"}>
                  {f.text}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="actions">
          {canSell ? (
            <button className="btn btn-go" onClick={sellChunk} disabled={busy}>
              {busy ? "Waiting for your wallet…" : p.chunks <= 1 ? `Sell all ${bag.symbol}` : `Sell chunk 1 (${usd(p.chunkUsd)})`}
            </button>
          ) : (
            <p className="muted">Connect the wallet that holds this bag to sell from here.</p>
          )}
          <div className="links">
            <button
              className="btn btn-quiet"
              onClick={() => navigator.clipboard.writeText(blink).then(() => notify("Blink link copied. Post it on X to get an exit card with sell buttons."))}
            >
              Copy Blink link
            </button>
            <a className="btn btn-quiet" href={`https://www.geckoterminal.com/solana/tokens/${bag.mint}`} target="_blank" rel="noreferrer">
              Charts on GeckoTerminal
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}

function Fact({ label, value, strong, alarm }) {
  return (
    <div className={`fact ${strong ? "is-strong" : ""} ${alarm ? "is-alarm" : ""}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

async function post(body) {
  const res = await fetch("/api/sell", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
