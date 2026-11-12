// Cookieless waitlist view counter (olalawal/AnewluvExpo#527).
//
// The /waitlist page sends one small ping per visit: { look, city, src }.
// No email, no IP, no cookie and no user agent are stored. With the Workers
// Analytics Engine binding WAITLIST_VIEWS each ping becomes one data point
// (blobs: look, city, channel); without the binding (Netlify, local runs,
// tests) the ping is accepted and dropped. Together with the per-city sign-up
// counts this gives the sign-up rate per look (#520: look C main, look A for a
// second market).
//
// Reading the counts after the Cloudflare move (owner's account), e.g.:
//   SELECT blob1 AS look, blob2 AS city, SUM(_sample_interval) AS views
//   FROM anewluv_waitlist_views
//   WHERE timestamp > NOW() - INTERVAL '30' DAY
//   GROUP BY look, city

import { WAITLIST_CITIES, WAITLIST_LOOK_IDS, channelSourceTag } from "../src/waitlist-shared.js";

const MAX_BODY_BYTES = 512;
const NO_CITY = "none";
const CITY_SLUGS = new Set(WAITLIST_CITIES.map((city) => city.slug));
// Link previews and crawlers are not visitors.
const NON_VISITOR_AGENT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless/i;

function empty(status) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

// The data point for one ping, or null when the ping is not a valid view.
export function waitlistViewPoint(payload) {
  if (!payload || typeof payload !== "object") return null;
  const look = String(payload.look ?? "");
  if (!WAITLIST_LOOK_IDS.includes(look)) return null;
  const rawCity = String(payload.city ?? "");
  const city = CITY_SLUGS.has(rawCity) ? rawCity : NO_CITY;
  const src = channelSourceTag(payload.src);
  return { blobs: [look, city, src], doubles: [1], indexes: [look] };
}

export async function handleWaitlistView(request, env) {
  if (request.method !== "POST") return empty(405);
  if (NON_VISITOR_AGENT.test(request.headers.get("user-agent") || "")) return empty(204);

  const text = await request.text().catch(() => "");
  if (!text || text.length > MAX_BODY_BYTES) return empty(400);
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return empty(400);
  }
  const point = waitlistViewPoint(payload);
  if (!point) return empty(400);

  const dataset = env?.WAITLIST_VIEWS;
  if (typeof dataset?.writeDataPoint === "function") dataset.writeDataPoint(point);
  return empty(204);
}
