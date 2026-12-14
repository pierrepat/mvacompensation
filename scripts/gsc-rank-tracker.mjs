import fs from "fs";
import path from "path";
import { GoogleAuth } from "google-auth-library";

/**
 * GSC Rank Tracker — pulls REAL positions, impressions, and clicks from
 * Google Search Console (not scraped SERPs) and stores weekly snapshots.
 *
 * Source of truth for mvacompensation.com search performance.
 *
 * Usage:
 *   node scripts/gsc-rank-tracker.mjs            # last 28 days (ending 3d ago)
 *   node scripts/gsc-rank-tracker.mjs --days 7   # custom trailing window
 */

const KEY_FILE = path.resolve("gsc-service-account.json");
const SITE = "sc-domain:mvacompensation.com";
const HISTORY_FILE = path.resolve("gsc-rank-history.json");

// GSC data lags ~2-3 days; end the window 3 days back so it's complete.
const LAG_DAYS = 3;
const argDays = (() => {
  const i = process.argv.indexOf("--days");
  return i !== -1 ? parseInt(process.argv[i + 1], 10) : 28;
})();

// Priority keywords to watch explicitly (exact-match against GSC queries).
// Everything else is surfaced automatically via top-queries / striking-distance.
const WATCHLIST = [
  // ES — head commercial intent (the money terms)
  "compensacion por accidente de carro",
  "compensación por accidente de auto",
  "abogado de accidente de carro",
  "abogado de accidentes",
  "cuanto pagan por accidente de carro",
  "accidente de carro sin papeles",
  "que hacer despues de un accidente de carro",
  "abogado de accidente en español",
  // EN — core
  "car accident settlement",
  "car accident no insurance",
  "spanish speaking car accident lawyer",
];

function fmtDate(d) {
  return d.toISOString().split("T")[0];
}
function daysAgo(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

async function main() {
  if (!fs.existsSync(KEY_FILE)) {
    console.error("Missing gsc-service-account.json in project root.");
    process.exit(1);
  }

  const endDate = fmtDate(daysAgo(LAG_DAYS));
  const startDate = fmtDate(daysAgo(LAG_DAYS + argDays));

  const auth = new GoogleAuth({
    keyFile: KEY_FILE,
    scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
  });
  const client = await auth.getClient();
  const base = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
    SITE
  )}/searchAnalytics/query`;

  const query = async (body) => {
    const r = await client.request({
      url: base,
      method: "POST",
      data: { startDate, endDate, ...body },
    });
    return r.data.rows || [];
  };

  const [totalsRow] = await query({});
  const totals = totalsRow || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  const queries = await query({ dimensions: ["query"], rowLimit: 1000 });
  const pages = await query({ dimensions: ["page"], rowLimit: 1000 });

  const byQuery = new Map(queries.map((r) => [r.keys[0].toLowerCase(), r]));

  const watch = WATCHLIST.map((kw) => {
    const r = byQuery.get(kw.toLowerCase());
    return r
      ? {
          keyword: kw,
          position: round(r.position),
          impressions: r.impressions,
          clicks: r.clicks,
        }
      : { keyword: kw, position: null, impressions: 0, clicks: 0 };
  });

  const snapshot = {
    captured_at: new Date().toISOString(),
    range: { startDate, endDate, days: argDays },
    totals: {
      clicks: totals.clicks,
      impressions: totals.impressions,
      ctr: round(totals.ctr, 4),
      position: round(totals.position),
    },
    watchlist: watch,
    top_queries: queries
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 50)
      .map((r) => ({
        query: r.keys[0],
        position: round(r.position),
        impressions: r.impressions,
        clicks: r.clicks,
      })),
    top_pages: pages
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 50)
      .map((r) => ({
        page: r.keys[0].replace("https://mvacompensation.com", ""),
        position: round(r.position),
        impressions: r.impressions,
        clicks: r.clicks,
      })),
  };

  // Load history + compute deltas vs the previous snapshot.
  let history = [];
  if (fs.existsSync(HISTORY_FILE)) {
    history = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf-8"));
  }
  const prev = history[history.length - 1];
  history.push(snapshot);
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));

  // ---- Console report ----
  const prevTotals = prev?.totals;
  console.log(`\n=== GSC PERFORMANCE  (${startDate} → ${endDate}, ${argDays}d) ===`);
  console.log(
    `  clicks ${totals.clicks}${delta(totals.clicks, prevTotals?.clicks)}   ` +
      `impressions ${totals.impressions}${delta(totals.impressions, prevTotals?.impressions)}   ` +
      `avg pos ${round(totals.position)}${delta(round(totals.position), prevTotals?.position, true)}`
  );

  const prevWatch = new Map((prev?.watchlist || []).map((w) => [w.keyword, w]));
  console.log(`\n=== WATCHLIST ===`);
  for (const w of watch) {
    const p = w.position == null ? " n/a " : String(w.position).padStart(5);
    const pv = prevWatch.get(w.keyword)?.position;
    const mv = w.position != null && pv != null ? posDelta(w.position, pv) : "";
    console.log(`  pos ${p}${mv.padEnd(7)} imp ${String(w.impressions).padStart(4)}  | ${w.keyword}`);
  }

  const striking = snapshot.top_queries
    .filter((q) => q.position != null && q.position <= 20 && q.impressions >= 2)
    .sort((a, b) => a.position - b.position);
  console.log(`\n=== STRIKING DISTANCE (pos ≤ 20, imp ≥ 2) — push these to page 1 ===`);
  if (!striking.length) console.log("  (none yet)");
  for (const q of striking) {
    console.log(`  pos ${String(q.position).padStart(5)}  imp ${String(q.impressions).padStart(4)}  | ${q.query}`);
  }

  // Biggest movers vs previous run.
  if (prev) {
    const prevQ = new Map(prev.top_queries.map((q) => [q.query, q.position]));
    const movers = snapshot.top_queries
      .filter((q) => prevQ.has(q.query) && q.position != null && prevQ.get(q.query) != null)
      .map((q) => ({ query: q.query, now: q.position, was: prevQ.get(q.query), change: prevQ.get(q.query) - q.position }))
      .filter((m) => Math.abs(m.change) >= 3)
      .sort((a, b) => b.change - a.change);
    if (movers.length) {
      console.log(`\n=== MOVERS vs last run ===`);
      for (const m of movers.slice(0, 15)) {
        const arrow = m.change > 0 ? "▲" : "▼";
        console.log(`  ${arrow} ${Math.abs(m.change).toFixed(1).padStart(5)}  ${m.was} → ${m.now}  | ${m.query}`);
      }
    }
  }

  console.log(`\nSnapshot saved to ${path.relative(process.cwd(), HISTORY_FILE)} (${history.length} total).`);
}

function round(n, dp = 1) {
  if (n == null) return null;
  const f = Math.pow(10, dp);
  return Math.round(n * f) / f;
}
function delta(now, was, lowerIsBetter = false) {
  if (was == null) return "";
  const d = round(now - was);
  if (d === 0) return " (=)";
  const sign = d > 0 ? "+" : "";
  return ` (${sign}${d})`;
}
function posDelta(now, was) {
  const d = round(was - now); // positive = improved (moved up)
  if (d === 0) return " =";
  return d > 0 ? ` ▲${d}` : ` ▼${Math.abs(d)}`;
}

main().catch((e) => {
  console.error("FAILED:", e.response?.data?.error?.message || e.message);
  process.exit(1);
});
