import fs from "fs";
import path from "path";

// Credential comes from the environment. The old version read it out of
// content-calendar.json, which is committed to a public repo — never do that.
// Local runs: export DATAFORSEO_AUTH=$(printf 'login:password' | base64)
const auth = process.env.DATAFORSEO_AUTH;
if (!auth) {
  console.error("FATAL: DATAFORSEO_AUTH is not set. Refusing to run.");
  process.exit(1);
}

const trackKeywords = [
  { keyword: "abogado accidente de carro", lang: "es" },
  { keyword: "compensacion por accidente de carro", lang: "es" },
  { keyword: "accidente de carro sin papeles", lang: "es" },
  { keyword: "cuanto pagan por accidente de carro", lang: "es" },
  { keyword: "abogado de accidente en houston", lang: "es" },
  { keyword: "que hacer despues de un accidente de carro", lang: "es" },
  { keyword: "abogado de accidente en español", lang: "es" },
  { keyword: "car accident settlement", lang: "en" },
  { keyword: "car accident no insurance", lang: "en" },
  { keyword: "spanish speaking car accident lawyer", lang: "en" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// DataForSEO throws a transient "Internal SE Server Error" (40101) fairly often.
// Retry it rather than recording a false "not ranking".
async function callWithRetry(payload, attempts = 3) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch("https://api.dataforseo.com/v3/serp/google/organic/live/advanced", {
        method: "POST",
        headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
        body: JSON.stringify([payload]),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const data = await res.json();
      const task = data.tasks?.[0];
      if (task?.status_code !== 20000) throw new Error(`API ${task?.status_code}: ${task?.status_message}`);
      return { result: task.result?.[0], cost: data.cost || 0 };
    } catch (e) {
      lastErr = e;
      if (i < attempts) await sleep(2000 * i);
    }
  }
  throw lastErr;
}

const results = [];
let cost = 0;
let checked = 0;
let failed = 0;

for (const { keyword, lang } of trackKeywords) {
  const base = { keyword, lang, date: new Date().toISOString().split("T")[0] };
  try {
    const { result, cost: c } = await callWithRetry({
      keyword,
      location_code: 2840,
      language_code: lang,
      device: "mobile",
      depth: 100,
    });
    cost += c;
    const items = result?.items || [];
    const ours = items.find((i) => i.type === "organic" && i.domain === "mvacompensation.com");
    const organicCount = items.filter((i) => i.type === "organic").length;

    // A SERP that came back with no organic results at all is a failed read,
    // not evidence that we don't rank. Record it as such.
    if (organicCount === 0) {
      failed++;
      results.push({ ...base, status: "check_failed", position: null, url: null, error: "SERP returned 0 organic results" });
      continue;
    }
    checked++;
    results.push({
      ...base,
      status: ours ? "ranked" : "not_in_top_100",
      position: ours?.rank_absolute ?? null,
      url: ours?.url ?? null,
      serp_depth_seen: organicCount,
    });
  } catch (e) {
    failed++;
    // Record the real reason. The old bare `catch {}` hid this for 63 days.
    results.push({ ...base, status: "check_failed", position: null, url: null, error: `${e.name}: ${e.message}` });
  }
}

// Domain-wide count — the metric that actually shows progress before we crack top 100.
let rankedTotals = null;
try {
  const totals = {};
  for (const lang of ["es", "en"]) {
    const res = await fetch("https://api.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ target: "mvacompensation.com", location_code: 2840, language_code: lang, limit: 1 }]),
    });
    const data = await res.json();
    cost += data.cost || 0;
    totals[lang] = data.tasks?.[0]?.result?.[0]?.total_count ?? null;
  }
  rankedTotals = totals;
} catch (e) {
  console.error("ranked_keywords lookup failed:", e.message);
}

const entry = {
  date: new Date().toISOString().split("T")[0],
  summary: { checked, failed, ranked: results.filter((r) => r.status === "ranked").length, ranked_keywords_total: rankedTotals, api_cost: Number(cost.toFixed(4)) },
  results,
};

// Never append a day that is entirely failures — that is what buried the signal
// under 62 days of empty commits.
const rankingFile = path.resolve("ranking-history.json");
let history = [];
if (fs.existsSync(rankingFile)) history = JSON.parse(fs.readFileSync(rankingFile, "utf-8"));

console.log("=== RANKING CHECK ===");
for (const r of results) {
  const label = r.status === "ranked" ? `#${r.position}` : r.status === "not_in_top_100" ? "not in top 100" : `CHECK FAILED (${r.error})`;
  console.log(`  ${r.keyword} (${r.lang}): ${label}`);
}
console.log(`\n  checked ok: ${checked}  failed: ${failed}  ranked: ${entry.summary.ranked}`);
console.log(`  domain-wide ranked keywords: ES=${rankedTotals?.es ?? "?"} EN=${rankedTotals?.en ?? "?"}`);
console.log(`  api cost: $${cost.toFixed(4)}`);

if (checked === 0) {
  console.error("\nFATAL: every keyword check failed — not writing history. Fix the cause above.");
  process.exit(1);
}

history.push(entry);
fs.writeFileSync(rankingFile, JSON.stringify(history, null, 2));

// Non-zero exit on partial failure so the scheduler surfaces it instead of
// silently committing a degraded result.
if (failed > 0) {
  console.error(`\nWARNING: ${failed} of ${trackKeywords.length} checks failed.`);
  process.exit(2);
}
