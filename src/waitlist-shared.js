// Shared by the /waitlist page (src/main.jsx) and the server function
// (netlify/functions/waitlist.js). Cities live in src/data/waitlist-cities.json:
// change a city there and neither side needs a code change.
import cities from "./data/waitlist-cities.json" with { type: "json" };

export const WAITLIST_CITIES = cities;

// Page looks (#520). The owner picked A (photo hero) as the main look and keeps
// C (editorial) for a like-for-like comparison: a city in waitlist-cities.json
// may name its look ("look": "a" or "c"); a city without one, or no city, gets
// the default A. `?look=` overrides for tests and reviews only.
// D (#520 concept 3 "Bold") and E (concept 1 "Unlock your city") are candidates for
// the board, reached only by ?look=d / ?look=e; F (concept 2 "Conversation") by ?look=f.
export const WAITLIST_LOOK_IDS = ["a", "b", "c", "d", "e", "f"];
export const WAITLIST_DEFAULT_LOOK = "a";
export function waitlistLookFor({ requested, citySlug } = {}) {
  const asked = String(requested ?? "").toLowerCase();
  if (WAITLIST_LOOK_IDS.includes(asked)) return asked;
  const cityLook = findWaitlistCity(citySlug)?.look;
  return WAITLIST_LOOK_IDS.includes(cityLook) ? cityLook : WAITLIST_DEFAULT_LOOK;
}
export const WAITLIST_AGE_BANDS = [
  ["18-20", "18-20"],
  ["21-29", "21-29"],
  ["30-44", "30-44"],
  ["45+", "45+"],
];
export const WAITLIST_GENDERS = [
  ["woman", "Woman"],
  ["man", "Man"],
  ["nonbinary", "Nonbinary"],
];
export const WAITLIST_SEEKING = [
  ["women", "Women"],
  ["men", "Men"],
  ["everyone", "Everyone"],
];
export const SOURCE_TAG_MAX_LENGTH = 40;

export function findWaitlistCity(slug) {
  return WAITLIST_CITIES.find((city) => city.slug === slug) || null;
}

// Channel tags (`?src=`) keep only [a-z0-9-], max 40.
export function sanitizeSourceTag(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, SOURCE_TAG_MAX_LENGTH);
}

// The channel a sign-up came from (`?src=x`, `?src=reddit` ...). The city has
// its own field, so this tag holds the channel only; no tag means "direct".
export const DIRECT_SOURCE_TAG = "direct";
export function channelSourceTag(value) {
  return sanitizeSourceTag(value) || DIRECT_SOURCE_TAG;
}

// The Xano endpoint refuses a part before the @ longer than 64 characters
// (RFC 5321 limit), so the page and the function refuse it first.
export const EMAIL_LOCAL_PART_MAX_LENGTH = 64;
export function emailLocalPartFits(email) {
  const at = String(email ?? "").lastIndexOf("@");
  return at > 0 && at <= EMAIL_LOCAL_PART_MAX_LENGTH;
}
