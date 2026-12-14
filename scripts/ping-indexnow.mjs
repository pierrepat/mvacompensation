// Submit URLs to IndexNow (Bing, Yahoo, DuckDuckGo via Bing, Yandex, Seznam...).
//
// Must run AFTER a deploy is live, never during the build: IndexNow fetches the
// key file to verify ownership, and a check that fails because the file is not
// deployed yet gets the key rejected (403 UserForbiddedToAccessSite) from then on.
// That is what broke the old key (mva2026indexnow).
//
// Usage:
//   node scripts/ping-indexnow.mjs                 URLs whose sitemap lastmod is in the last 7 days
//   node scripts/ping-indexnow.mjs --all           every URL in the live sitemap
//   node scripts/ping-indexnow.mjs --days 30       lastmod in the last 30 days
//   node scripts/ping-indexnow.mjs URL [URL...]    just these URLs
//
// Exit code is always 0 when run from the Netlify plugin (see netlify/plugins/indexnow),
// so a failed ping never fails a deploy.

import { pathToFileURL } from "node:url";

const HOST = "mvacompensation.com";
// The key file lives in public/<KEY>.txt and is deployed as a static file.
export const KEY = "e4cc0513427ea5f71b8c196bfc617034";
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const ENDPOINT = "https://api.indexnow.org/indexnow";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function keyFileIsLive({ tries = 6, waitMs = 10_000 } = {}) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(KEY_LOCATION, { redirect: "manual", cache: "no-store" });
      const body = res.status === 200 ? (await res.text()).trim() : "";
      if (body === KEY) return true;
      console.log(`Key file not live yet (HTTP ${res.status}), try ${i}/${tries}`);
    } catch (err) {
      console.log(`Key file fetch failed (${err.message}), try ${i}/${tries}`);
    }
    if (i < tries) await sleep(waitMs);
  }
  return false;
}

async function sitemapUrls({ all, days }) {
  const res = await fetch(`https://${HOST}/sitemap.xml`, { cache: "no-store" });
  if (!res.ok) throw new Error(`sitemap.xml returned ${res.status}`);
  const xml = await res.text();
  const cutoff = Date.now() - days * 86_400_000;
  const urls = [];
  for (const block of xml.split("<url>").slice(1)) {
    const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1]?.trim();
    const lastmod = block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]?.trim();
    if (!loc) continue;
    if (all || (lastmod && new Date(lastmod).getTime() >= cutoff)) urls.push(loc);
  }
  return urls;
}

export async function pingIndexNow(argv = []) {
  const all = argv.includes("--all");
  const daysIdx = argv.indexOf("--days");
  const days = daysIdx >= 0 ? Number(argv[daysIdx + 1]) || 7 : 7;
  const explicit = argv.filter((a, i) => a.startsWith("http") && argv[i - 1] !== "--days");

  if (!(await keyFileIsLive())) {
    console.log(`IndexNow skipped: ${KEY_LOCATION} is not serving the key. Submitting now would get the key rejected.`);
    return { ok: false, reason: "key-not-live" };
  }

  const urls = explicit.length ? explicit : await sitemapUrls({ all, days });
  if (!urls.length) {
    console.log(`IndexNow: no URLs changed in the last ${days} days, nothing to submit.`);
    return { ok: true, submitted: 0 };
  }

  console.log(`Submitting ${urls.length} URL(s) to IndexNow...`);
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: urls.slice(0, 10_000) }),
  });
  const text = await res.text();
  // 200 = accepted, 202 = accepted, key validation pending. Both are fine.
  console.log(`IndexNow response: ${res.status} ${res.statusText} ${text}`.trim());
  return { ok: res.status === 200 || res.status === 202, status: res.status, submitted: urls.length };
}

// Run directly from the command line
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await pingIndexNow(process.argv.slice(2));
  process.exit(result.ok ? 0 : 1);
}
