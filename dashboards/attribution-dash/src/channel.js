// Channel rules for one page view. Code, not AI. First matching rule wins.
// Note: Meta adds fbclid to ORGANIC clicks too, so fbclid alone means "Meta", not "Meta paid".
// Our Meta ads carry utm_medium=paid (GHL attributionSource confirms), which is what marks them paid.

const OWN = /(^|\.)example\.com$/;
const SOCIAL = [
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "facebook"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "x"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)pinterest\.[a-z.]+$/, "pinterest"],
];
const AI = [
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, "chatgpt"],
  [/(^|\.)perplexity\.ai$/, "perplexity"],
  [/(^|\.)claude\.ai$/, "claude"],
  [/(^|\.)gemini\.google\.com$/, "gemini"],
  [/(^|\.)copilot\.microsoft\.com$/, "copilot"],
];
const SEARCH = [
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)search\.yahoo\.com$|(^|\.)yahoo\.com$/, "yahoo"],
  [/(^|\.)ecosia\.org$/, "ecosia"],
  [/(^|\.)search\.brave\.com$/, "brave"],
];
const META_SRC = /^(fb|facebook|ig|instagram|meta|an|audience_network|messenger)$/i;
const PAID_MED = /^(paid|cpc|ppc|paid_social|paidsocial|paid-social|ads?|cpm|display)$/i;

function match(list, host) {
  for (const [re, name] of list) if (re.test(host)) return name;
  return null;
}

/** @param t touch with lowercase utm_* fields, click ids, referrer_host */
export function channelOf(t) {
  const src = (t.utm_source || "").toLowerCase();
  const med = (t.utm_medium || "").toLowerCase();
  const ref = (t.referrer_host || "").toLowerCase();

  // Our own booking confirmation redirect (utm_medium=confirmation / booked_via / cid) is not a marketing touch.
  if (med === "confirmation" || t.cid) return ["internal", "booking_confirm"];
  if (t.gclid || t.gbraid || t.wbraid) return ["google_paid", "google"];
  if (src === "google" && PAID_MED.test(med)) return ["google_paid", "google"];
  if (t.msclkid || (src === "bing" && PAID_MED.test(med))) return ["bing_paid", "bing"];
  if (t.ttclid || (src === "tiktok" && PAID_MED.test(med))) return ["tiktok_paid", "tiktok"];
  if (t.li_fat_id || (src === "linkedin" && PAID_MED.test(med))) return ["linkedin_paid", "linkedin"];
  if (META_SRC.test(src) && PAID_MED.test(med)) return ["meta_paid", src];
  if (/^(email|e-mail|newsletter)$/.test(med)) return ["email", src || null];
  if (med === "sms") return ["sms", src || null];
  if (src || med) {
    if (META_SRC.test(src)) return ["organic_social", src];
    if (PAID_MED.test(med)) return ["other_paid", src || null];
    if (/social|organic|bio|story|reel|post|dm/.test(med)) return ["organic_social", src || null];
    return ["campaign_other", src || med];
  }
  if (t.fbclid) return ["organic_social", match(SOCIAL, ref) || "meta"];
  if (!ref) return ["direct", null];
  if (OWN.test(ref)) return ["internal", null];
  let name;
  if ((name = match(SOCIAL, ref))) return ["organic_social", name];
  if ((name = match(AI, ref))) return ["ai_search", name];
  if ((name = match(SEARCH, ref))) return ["organic_search", name];
  return ["referral", ref];
}
