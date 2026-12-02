// Draws a 1200x630 share card of the exit report, then shares or downloads it and
// opens a prefilled post on X. Returns a short status message for the toast.

const C = { wall: "#EDEFEA", ink: "#14201A", steel: "#5F6B63", safe: "#0A8A4A", alarm: "#D4251C", hazard: "#F0B323" };

const money = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

export async function shareReport(report) {
  const { screenUsd, exitUsd, airUsd, airPct } = report.summary;
  await document.fonts?.load?.("800 64px Overpass").catch(() => {});

  const cv = document.createElement("canvas");
  cv.width = 1200;
  cv.height = 630;
  const g = cv.getContext("2d");
  const font = (w, s) => `${w} ${s}px Overpass, system-ui, sans-serif`;

  g.fillStyle = C.wall;
  g.fillRect(0, 0, 1200, 630);

  // Exit sign
  g.fillStyle = C.safe;
  roundRect(g, 60, 60, 1080, 250, 18);
  g.fill();
  g.fillStyle = "#fff";
  g.font = font(700, 30);
  g.fillText("Exit value", 110, 130);
  g.font = font(900, 110);
  g.fillText(money(exitUsd), 104, 245);
  g.font = font(500, 26);
  g.fillText("what my Solana bags fetch if I sell now", 110, 285);

  // Screen value and air
  g.fillStyle = C.ink;
  g.font = font(600, 30);
  g.fillText(`Screen value ${money(screenUsd)}`, 60, 380);
  g.fillStyle = C.alarm;
  g.fillText(`Air ${money(airUsd)} (${Math.round(airPct)}%)`, 60, 425);

  // Bar with hazard stripes for the air
  const x = 60, y = 455, w = 1080, h = 44;
  const exitW = screenUsd > 0 ? (exitUsd / screenUsd) * w : 0;
  g.fillStyle = C.safe;
  g.fillRect(x, y, exitW, h);
  g.save();
  g.beginPath();
  g.rect(x + exitW, y, w - exitW, h);
  g.clip();
  g.fillStyle = C.hazard;
  g.fillRect(x + exitW, y, w - exitW, h);
  g.fillStyle = C.ink;
  for (let i = -h; i < w + h; i += 28) {
    g.beginPath();
    g.moveTo(x + i, y + h);
    g.lineTo(x + i + 14, y + h);
    g.lineTo(x + i + 14 + h, y);
    g.lineTo(x + i + h, y);
    g.fill();
  }
  g.restore();

  g.fillStyle = C.steel;
  g.font = font(500, 22);
  g.fillText("Fire Exit. Data by CoinGecko, quotes by Jupiter.", 60, 570);

  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  const text = `My Solana bags: ${money(screenUsd)} on screen, ${money(exitUsd)} if I actually sold. ${Math.round(airPct)}% is air. Checked with Fire Exit`;
  const file = new File([blob], "fire-exit-report.png", { type: "image/png" });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return null;
    } catch {
      /* user cancelled: fall through to download */
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "fire-exit-report.png";
  a.click();
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  return "Card downloaded. Attach it to the post that just opened on X.";
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
