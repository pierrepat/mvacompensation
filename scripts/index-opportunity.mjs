import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { GoogleAuth } from "google-auth-library";

/**
 * Ranks non-indexed pages by opportunity so content work goes where the
 * demand is. Joins: gsc-inspection.json (index status) + GSC search analytics
 * (16-month impressions/clicks per page) + DataForSEO search volume for each
 * page's primary keyword + word count / template-duplication signals.
 *
 * Usage: node scripts/index-opportunity.mjs  -> index-opportunity.json + table
 */

const SITE = "sc-domain:mvacompensation.com";
const BASE = "https://mvacompensation.com";
const DFS_AUTH =
  process.env.DATAFORSEO_AUTH ||
  JSON.parse(fs.readFileSync("content-calendar.json", "utf8")).config?.dataforseo_base64_auth;

const fmt = (d) => d.toISOString().split("T")[0];

async function gscPages(client) {
  const end = new Date();
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - 480);
  const r = await client.request({
    url: `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`,
    method: "POST",
    data: { startDate: fmt(start), endDate: fmt(end), dimensions: ["page"], rowLimit: 5000 },
  });
  const m = {};
  for (const row of r.data.rows || []) m[row.keys[0]] = { impressions: row.impressions, clicks: row.clicks, position: row.position };
  return m;
}

async function dfsVolume(keywords, lang) {
  if (!keywords.length) return {};
  const res = await fetch("https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live", {
    method: "POST",
    headers: { Authorization: `Basic ${DFS_AUTH}`, "Content-Type": "application/json" },
    body: JSON.stringify([{ keywords, language_code: lang, location_code: 2840 }]),
  });
  const j = await res.json();
  const out = {};
  for (const t of j.tasks || []) {
    if (t.status_code !== 20000) console.error("DFS task error:", t.status_message);
    for (const item of t.result || []) out[item.keyword.toLowerCase()] = { volume: item.search_volume, cpc: item.cpc, competition: item.competition };
  }
  return out;
}

function pageMeta(p) {
  const m = p.match(/^\/(en|es)\/(estados|guias|lesiones|ciudades)\/([^?/]+)$/);
  if (!m) return null;
  const f = `content/${m[1]}/${m[2]}/${m[3]}.mdx`;
  if (!fs.existsSync(f)) return null;
  const { data, content } = matter(fs.readFileSync(f, "utf8"));
  return { locale: m[1], section: m[2], slug: m[3], file: f, words: content.split(/\s+/).length, keywords: data.keywords || [], title: data.title };
}

async function main() {
  const insp = JSON.parse(fs.readFileSync("gsc-inspection.json", "utf8")).results;
  const auth = new GoogleAuth({ keyFile: "gsc-service-account.json", scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  const client = await auth.getClient();
  const gsc = await gscPages(client);

  const rows = [];
  const kwByLang = { en: new Set(), es: new Set() };
  for (const r of insp) {
    const p = r.url.replace(BASE, "");
    const meta = pageMeta(p);
    if (!meta) continue;
    meta.keywords.forEach((k) => kwByLang[meta.locale].add(k.toLowerCase()));
    rows.push({ path: p, state: r.coverageState, indexed: r.verdict === "PASS", lastCrawl: r.lastCrawlTime, ...meta, gsc: gsc[r.url] || { impressions: 0, clicks: 0 } });
  }

  const vol = { ...(await dfsVolume([...kwByLang.es], "es")), ...(await dfsVolume([...kwByLang.en], "en")) };

  for (const row of rows) {
    const kws = row.keywords.map((k) => ({ keyword: k, ...(vol[k.toLowerCase()] || { volume: null }) }));
    row.keywordVolumes = kws;
    row.totalVolume = kws.reduce((s, k) => s + (k.volume || 0), 0);
    row.primary = kws.sort((a, b) => (b.volume || 0) - (a.volume || 0))[0] || null;
    // Opportunity: demand (volume) + proof Google already shows it (impressions)
    row.score = row.totalVolume + row.gsc.impressions * 2;
  }
  rows.sort((a, b) => b.score - a.score);
  fs.writeFileSync("index-opportunity.json", JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2));

  const notIdx = rows.filter((r) => !r.indexed);
  console.log(`Content pages: ${rows.length}, not indexed: ${notIdx.length}\n`);
  console.log("score  vol   impr  clk  words  status                              path  | primary keyword");
  for (const r of notIdx) {
    console.log(
      String(r.score).padStart(5),
      String(r.totalVolume).padStart(5),
      String(r.gsc.impressions).padStart(5),
      String(r.gsc.clicks).padStart(4),
      String(r.words).padStart(6),
      (r.state || "").slice(0, 34).padEnd(35),
      r.path.padEnd(52),
      "|", r.primary ? `${r.primary.keyword} (${r.primary.volume ?? "?"})` : ""
    );
  }
  console.log("\n== indexed pages, for reference (top 15 by impressions)");
  for (const r of rows.filter((r) => r.indexed).sort((a, b) => b.gsc.impressions - a.gsc.impressions).slice(0, 15))
    console.log(String(r.gsc.impressions).padStart(6), String(r.gsc.clicks).padStart(4), String(r.words).padStart(6), r.path);
}
main().catch((e) => { console.error(e); process.exit(1); });
