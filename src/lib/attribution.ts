// Visitor attribution, captured on the FIRST page of a visit (not on the quiz).
// The quiz used to record document.referrer when the quiz mounted, which only
// worked by luck (client-side navigation keeps the original referrer). A full
// page load before the quiz would have recorded our own article as the source.
//
// - session touch (sessionStorage): first page + external referrer of this visit
// - first touch (localStorage, 30 days): first page + referrer of the first visit,
//   so a reader who comes back later via bookmark is still credited to Bing/Google.

const SESSION_KEY = "mva_session_touch";
const FIRST_KEY = "mva_first_touch";
const FIRST_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PARAM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "msclkid"] as const;

export type Touch = {
  landing_url: string;
  referrer: string; // external referrer only; "" = direct / unknown
  ts: number;
} & Partial<Record<(typeof PARAM_KEYS)[number], string>>;

function externalReferrer(): string {
  try {
    if (!document.referrer) return "";
    return new URL(document.referrer).host === window.location.host ? "" : document.referrer;
  } catch {
    return "";
  }
}

function currentTouch(): Touch {
  const params = new URLSearchParams(window.location.search);
  const t: Touch = { landing_url: window.location.href, referrer: externalReferrer(), ts: Date.now() };
  for (const k of PARAM_KEYS) {
    const v = params.get(k);
    if (v) t[k] = v;
  }
  return t;
}

/** Call on every page view; only the first call of a visit / of 30 days is stored. */
export function captureAttribution(): void {
  try {
    if (!sessionStorage.getItem(SESSION_KEY)) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(currentTouch()));
    }
    const first = localStorage.getItem(FIRST_KEY);
    const expired = first ? Date.now() - (JSON.parse(first).ts || 0) > FIRST_TTL_MS : true;
    if (expired) localStorage.setItem(FIRST_KEY, sessionStorage.getItem(SESSION_KEY)!);
  } catch {
    /* storage blocked (private mode): attribution is best-effort */
  }
}

export function getAttribution(): { session: Partial<Touch>; first: Partial<Touch> } {
  const read = (s: Storage, k: string) => {
    try {
      return JSON.parse(s.getItem(k) || "{}");
    } catch {
      return {};
    }
  };
  return { session: read(sessionStorage, SESSION_KEY), first: read(localStorage, FIRST_KEY) };
}
