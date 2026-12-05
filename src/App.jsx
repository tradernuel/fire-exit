import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { pct, shortAddr, usd } from "./format";
import ExitSign from "./components/ExitSign";
import BagRow from "./components/BagRow";
import BagDetail from "./components/BagDetail";
import { shareReport } from "./share";
import { sampleAnalysis } from "../lib/sample.js";

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export default function App() {
  const { publicKey } = useWallet();
  const [input, setInput] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = useCallback((text, link) => {
    setToast({ text, link });
    setTimeout(() => setToast(null), 7000);
  }, []);

  const run = useCallback(async (address, demo = false) => {
    setLoading(true);
    setError(null);
    setOpen(null);
    try {
      let res, data;
      try {
        res = await fetch(demo ? "/api/analyze?demo=1" : `/api/analyze?address=${address}`);
        data = await res.json();
      } catch {
        // Static hosting (no API): the sample still works, computed in the browser.
        if (!demo) throw new Error("The Fire Exit API isn't reachable from this copy of the site.");
        res = { ok: true };
        data = sampleAnalysis();
      }
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      setReport(data);
      const url = new URL(window.location.href);
      url.search = demo ? "?demo=1" : `?address=${address}`;
      window.history.replaceState(null, "", url);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Deep links: ?address=... or ?demo=1
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("demo") === "1") run(null, true);
    else if (ADDRESS.test(q.get("address") || "")) {
      setInput(q.get("address"));
      run(q.get("address"));
    }
  }, [run]);

  // Check the connected wallet as soon as it connects, unless a report is already showing.
  useEffect(() => {
    if (publicKey && !report && !loading) {
      setInput(publicKey.toBase58());
      run(publicKey.toBase58());
    }
  }, [publicKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e) => {
    e.preventDefault();
    const a = input.trim();
    if (!ADDRESS.test(a)) return setError("That doesn't look like a Solana wallet address.");
    run(a);
  };

  const isOwner = report && publicKey && publicKey.toBase58() === report.owner;
  const bag = report?.bags.find((b) => b.mint === open);

  return (
    <>
      <header className="top">
        <div className="wrap top-in">
          <a href="/" className="brand" aria-label="Fire Exit home">
            <Logo /> Fire Exit
          </a>
          <WalletMultiButton />
        </div>
      </header>

      <main className="wrap">
        <section className={`hero ${report ? "is-compact" : ""}`}>
          {!report && (
            <>
              <h1>What are your bags really worth?</h1>
              <p className="lede">
                Fire Exit checks every token in a Solana wallet against real liquidity and tells you what you'd get if you
                sold now, then plans the safest way out.
              </p>
            </>
          )}
          <form className="lookup" onSubmit={submit}>
            <label htmlFor="addr" className="sr-only">
              Solana wallet address
            </label>
            <input
              id="addr"
              placeholder="Paste a Solana wallet address"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck="false"
              autoComplete="off"
            />
            <button className="btn btn-go" disabled={loading}>
              {loading ? "Checking…" : "Check exit value"}
            </button>
          </form>
          {!report && !loading && (
            <p className="alt">
              Or connect your wallet above, or{" "}
              <button className="linkish" onClick={() => run(null, true)}>
                try a sample wallet
              </button>
              .
            </p>
          )}
          {error && <p className="err">{error}</p>}
        </section>

        {loading && <p className="loading">Reading balances, pools and live quotes…</p>}

        {report && !loading && (
          <>
            {report.source === "sample" && (
              <p className="sample-note">
                Sample wallet with illustrative numbers. Paste a real address or connect a wallet to check yours.
              </p>
            )}
            <ExitSign summary={report.summary} owner={report.owner} sample={report.source === "sample"} />

            <div className="report-head">
              <h2>
                {report.bags.length ? "Your bags, most air first" : "Nothing to exit"}
              </h2>
              {report.bags.length > 0 && (
                <button className="btn btn-quiet" onClick={() => shareReport(report).then((m) => m && notify(m))}>
                  Share my exit report
                </button>
              )}
            </div>

            {report.bags.length ? (
              <ol className="bags">
                {report.bags.map((b) => (
                  <BagRow key={b.mint} bag={b} onOpen={() => setOpen(b.mint)} />
                ))}
              </ol>
            ) : (
              <p className="empty">This wallet holds no priced tokens worth $5 or more, apart from SOL and stablecoins.</p>
            )}

            <p className="footnote">
              {skippedText(report.skipped)} Checked {new Date(report.asOf).toLocaleString()} for{" "}
              {shortAddr(report.owner)}. Exit value uses a live Jupiter quote where one exists, otherwise the pool model.
            </p>
            <p className="footnote">Data provided by <a href="https://www.coingecko.com/en/api?utm_source=fire-exit&utm_medium=referral" target="_blank" rel="noreferrer">CoinGecko</a>.</p>
          </>
        )}
      </main>

      <footer className="wrap foot">
        <p>
          Data provided by{" "}
          <a href="https://www.coingecko.com/en/api?utm_source=fire-exit&utm_medium=referral" target="_blank" rel="noreferrer">CoinGecko</a>
          . Quotes and swaps by Jupiter. Fire Exit never holds your funds: you sign every sale in your own wallet. Not
          financial advice.
        </p>
      </footer>

      {bag && (
        <BagDetail bag={bag} canSell={isOwner && report.source !== "sample"} onClose={() => setOpen(null)} notify={notify} />
      )}

      <div className="toast-zone" aria-live="polite">
        {toast && (
          <div className="toast">
            {toast.text}{" "}
            {toast.link && (
              <a href={toast.link} target="_blank" rel="noreferrer">
                View on Solscan
              </a>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function skippedText({ dust = 0, unpriced = 0, beyondLimit = 0 } = {}) {
  const parts = [];
  if (dust) parts.push(`${dust} dust balance${dust > 1 ? "s" : ""} under $5`);
  if (unpriced) parts.push(`${unpriced} token${unpriced > 1 ? "s" : ""} with no market price`);
  if (beyondLimit) parts.push(`${beyondLimit} smaller bag${beyondLimit > 1 ? "s" : ""} beyond the top 25`);
  return parts.length ? `Left out: ${parts.join(", ")}.` : "";
}

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <rect width="32" height="32" rx="5" fill="var(--safe)" />
      <rect x="18" y="7" width="8" height="18" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path d="M5 16h10m-4-4 4 4-4 4" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export { pct, usd };
