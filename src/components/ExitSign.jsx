import { pct, usd } from "../format";

// The signature element: an illuminated exit sign carrying the one number that
// matters, with the screen value above it and the "air" between them striped
// like hazard tape.
export default function ExitSign({ summary }) {
  const { screenUsd, exitUsd, airUsd, airPct } = summary;
  const exitShare = screenUsd > 0 ? (exitUsd / screenUsd) * 100 : 0;
  return (
    <section className="sign-wrap" aria-label="Exit value summary">
      <div className="sign">
        <svg className="sign-icon" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="28" y="8" width="13" height="32" fill="none" stroke="currentColor" strokeWidth="3.5" />
          <path d="M6 24h17m-6-7 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div>
          <p className="sign-label">Exit value</p>
          <p className="sign-num">{usd(exitUsd, { exact: exitUsd < 1e6 })}</p>
          <p className="sign-sub">what these bags fetch if you sell everything now</p>
        </div>
      </div>
      <div className="screen">
        <p className="screen-row">
          <span>Screen value</span>
          <strong>{usd(screenUsd, { exact: screenUsd < 1e6 })}</strong>
        </p>
        <p className="screen-row air">
          <span>Air</span>
          <strong>
            {usd(airUsd, { exact: airUsd < 1e6 })} ({pct(airPct)})
          </strong>
        </p>
        <div className="bar bar-lg" role="img" aria-label={`${pct(exitShare)} of the screen value is real exit value`}>
          <span className="bar-exit" style={{ width: `${exitShare}%` }} />
          <span className="bar-air" style={{ width: `${100 - exitShare}%` }} />
        </div>
      </div>
    </section>
  );
}
