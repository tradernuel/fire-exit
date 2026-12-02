import { duration, pct, usd } from "../format";

export default function BagRow({ bag, onOpen }) {
  const exitShare = bag.valueUsd > 0 ? (bag.exitUsd / bag.valueUsd) * 100 : 0;
  const danger = bag.flags.filter((f) => f.level === "danger").length;
  const warn = bag.flags.length - danger;
  const level = bag.haircutPct >= 25 || danger ? "is-alarm" : bag.haircutPct >= 8 || warn ? "is-hazard" : "is-calm";

  return (
    <li>
      <button className={`bag ${level}`} onClick={onOpen} aria-label={`${bag.symbol}: details and exit plan`}>
        <span className="tok">
          {bag.image ? <img src={bag.image} alt="" width="32" height="32" /> : <span className="tok-ph">{bag.symbol?.[0]}</span>}
          <span className="tok-txt">
            <strong>{bag.symbol}</strong>
            <span className="muted">{bag.name}</span>
          </span>
        </span>

        <span className="vals">
          <span className="val-exit">{usd(bag.exitUsd)}</span>
          <span className="muted">of {usd(bag.valueUsd)} on screen</span>
        </span>

        <span className="bar" aria-hidden="true">
          <span className="bar-exit" style={{ width: `${exitShare}%` }} />
          <span className="bar-air" style={{ width: `${100 - exitShare}%` }} />
        </span>

        <span className="haircut">
          <strong>{pct(bag.haircutPct, bag.haircutPct < 10 ? 1 : 0)}</strong>
          <span className="muted">air</span>
        </span>

        <span className="time">
          <strong>{bag.plan.chunks <= 1 ? "now" : duration(bag.plan.totalHours)}</strong>
          <span className="muted">clean exit</span>
        </span>

        <span className="flags">
          {danger > 0 && <span className="chip chip-alarm">{danger} danger</span>}
          {warn > 0 && <span className="chip chip-hazard">{warn} warning{warn > 1 ? "s" : ""}</span>}
          {!bag.flags.length && <span className="chip chip-calm">no flags</span>}
        </span>
      </button>
    </li>
  );
}
