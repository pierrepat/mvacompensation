import { GoogleAuth } from "google-auth-library";

// Re-submits the sitemap to GSC so Google re-reads the (now real) lastmod
// dates. Needs the write scope; the service account is a site owner.
const SITE = "sc-domain:mvacompensation.com";
const SITEMAP = "https://mvacompensation.com/sitemap.xml";

const auth = new GoogleAuth({
  keyFile: "gsc-service-account.json",
  scopes: ["https://www.googleapis.com/auth/webmasters"],
});
const client = await auth.getClient();
const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/sitemaps/${encodeURIComponent(SITEMAP)}`;
await client.request({ url, method: "PUT" });
const r = await client.request({ url });
console.log("Resubmitted:", r.data.path, "lastSubmitted:", r.data.lastSubmitted);
