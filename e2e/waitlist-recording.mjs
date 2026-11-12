// LOCAL RECORDING for olalawal/AnewluvExpo#520. Test data only; no real service.
//
// Needs: scripts/mock-xano-waitlist.mjs and scripts/local-waitlist-preview.mjs
// running (see the header of the latter), CODEX_NODE_MODULES pointing at a
// node_modules folder that holds `playwright`, and BROWSER_EXECUTABLE.
// Writes desktop.webm and phone.webm into OUT_DIR.
import { createRequire } from "node:module";
import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const modules = process.env.CODEX_NODE_MODULES;
if (!modules) throw new Error("CODEX_NODE_MODULES is required");
const { chromium } = require(`${modules}/playwright`);

const SITE = process.env.SITE_URL || "http://127.0.0.1:8791";
const MOCK = process.env.MOCK_URL || "http://127.0.0.1:8789";
const OUT_DIR = process.env.OUT_DIR || "H:/Temp/anewluv/waitlist-clips";
// LOOK=a|b|c records one candidate design; it also shortens the run to one
// sign-up with no counts view, for side-by-side comparison clips.
const LOOK = process.env.LOOK || "";
const IP_OFFSET = Number(process.env.IP_OFFSET || 0);
mkdirSync(OUT_DIR, { recursive: true });

const profiles = [
  { name: "desktop", viewport: { width: 1280, height: 800 }, ip: "198.51.100.11", mobile: false },
  { name: "phone", viewport: { width: 390, height: 844 }, ip: "198.51.100.12", mobile: true },
];
const allSignups = [
  { city: "missoula-mt", src: "x", label: "Missoula, MT", email: "wl-test-{p}-1@mail.invalid", age: "21-29", gender: "woman", seeking: "men" },
  { city: "denver-co", src: "reddit", label: "Denver, CO", email: "wl-test-{p}-2@mail.invalid", age: "30-44", gender: "man", seeking: "women" },
];
const signups = LOOK ? allSignups.slice(0, 1) : allSignups;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// BROWSER_ARGS (space separated), e.g. "--use-angle=d3d11 --enable-gpu-rasterization" to draw on the GPU.
const browserArgs = (process.env.BROWSER_ARGS || "").split(" ").filter(Boolean);
const browser = await chromium.launch({
  args: browserArgs,
  executablePath: process.env.BROWSER_EXECUTABLE,
  headless: true,
});

for (const profile of profiles) {
  const videoDir = join(OUT_DIR, `_raw-${profile.name}`);
  const context = await browser.newContext({
    extraHTTPHeaders: {
      "x-local-test-client-ip": profile.ip.replace(/\d+$/, (n) => String(Number(n) + IP_OFFSET)),
    },
    hasTouch: profile.mobile,
    isMobile: profile.mobile,
    recordVideo: { dir: videoDir, size: profile.viewport },
    viewport: profile.viewport,
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: SITE });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));

  for (const [index, signup] of signups.entries()) {
    const look = LOOK ? `&look=${LOOK}` : "";
    await page.goto(`${SITE}/waitlist?city=${signup.city}&src=${signup.src}${look}`);
    await page.locator('input[name="city_slug"]').first().waitFor({ state: "attached" });
    if (index === 0) {
      // Looks that show no cookie notice (D, E) have no button: do not wait for one.
      await page.getByRole("button", { name: /^(OK|Accept)$/ }).click({ timeout: 1500 }).catch(() => {});
    }
    const selected = await page
      .locator('input[name="city_slug"]:checked')
      .inputValue()
      .catch(() => "");
    if (selected !== signup.city) throw new Error(`city preselect failed: ${selected}`);
    // The phone cookie banner sits at the end of the page; start from the top.
    await page.evaluate(() => window.scrollTo(0, 0));
    await pause(LOOK ? 1100 : 1600);
    // On a phone, Join is pressed where a person would: the bar at the bottom of the
    // screen while it shows (clicking the form's own button would scroll the page to it).
    const pressJoin = async () => {
      const bar = page.locator(".waitlist-stickybar.is-shown button");
      if (await bar.isVisible().catch(() => false)) await bar.click();
      else await page.getByRole("button", { name: "Join the waitlist" }).click();
    };
    // Look clips judge the look: the error state is shown in the full run and in stills.
    if (index === 0 && !LOOK) {
      // Show the error state once: pressing Join with no email names the field.
      await pressJoin();
      await page.locator(".waitlist-field-error").waitFor();
      await pause(1400);
    }

    // Age, gender and seeking are tap chips (radio buttons inside labels).
    const chip = (name, value) =>
      page.locator(`label.waitlist-chip:has(input[name="${name}"][value="${value}"])`);
    const convo = LOOK === "f";
    if (convo) {
      // Look F asks one question at a time: Continue sends the city from the link,
      // then one tap per answer once Anewluv has "typed" the question; email last.
      // The pointer leaves after each tap, as a finger would (no hover on the next row).
      const typed = () => page.locator(".convo-bubble.is-typing").waitFor({ state: "detached" });
      await typed();
      await pause(500);
      await page.locator(".convo-send").click();
      await page.mouse.move(2, 2);
      for (const [name, value] of [["gender", signup.gender], ["seeking", signup.seeking], ["age_band", signup.age]]) {
        await typed();
        await pause(450);
        await chip(name, value).click();
        await page.mouse.move(2, 2);
        await pause(300);
      }
      await page.locator('input[name="email"]').waitFor();
      await typed();
      await pause(450);
    }
    // Look clips type a plain demo address (reserved example.com domain, mock server only).
    const email = LOOK
      ? `maya${Date.now() % 1000}@example.com`
      : signup.email.replace("{p}", `${profile.name}${LOOK}${Date.now() % 100000}`);
    await page.locator('input[name="email"]').pressSequentially(email, { delay: LOOK === "f" ? 32 : 45 });
    // A person scrolls smoothly to a field that is off screen (or under the phone's
    // Join bar) before tapping it; Playwright alone would jump there.
    const reach = async (locator) => {
      const moved = await locator.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const bar = document.querySelector(".waitlist-stickybar.is-shown");
        const covered = bar ? bar.getBoundingClientRect().height : 0;
        if (box.top >= 80 && box.bottom <= window.innerHeight - covered) return false;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        return true;
      });
      if (moved) await pause(600);
    };
    // Looks A and C on a phone ask in two steps: Continue opens the about-you step.
    const next = page.locator(".waitlist-continue");
    if (await next.isVisible().catch(() => false)) {
      await pause(400);
      await reach(next);
      await next.click();
      await pause(900);
    }
    for (const [name, value] of convo ? [] : [["age_band", signup.age], ["gender", signup.gender], ["seeking", signup.seeking]]) {
      await reach(chip(name, value));
      await chip(name, value).click();
      await pause(250);
    }
    await reach(page.locator('input[name="adult_confirmed"]'));
    await page.locator('input[name="adult_confirmed"]').check();
    await pause(500);

    await pause(500);
    // The page heading changes on success.
    const success = page.getByRole("heading", { level: 1, name: /^You.re (on the list|in,)/ });
    // The button is always enabled; if the security check has no token yet
    // the page says so, and the click is repeated once it is ready.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await pressJoin();
      const done = await success.waitFor({ timeout: 2500 }).then(() => true, () => false);
      if (done) break;
    }
    await success.waitFor({ timeout: 15000 });
    await pause(LOOK ? 1200 : 1500);
    await page.getByRole("button", { name: "Copy link" }).click();
    await page.getByRole("button", { name: "Copied" }).waitFor();
    // Look clips end soon after the copy (the owner's rule: little idle padding).
    await pause(LOOK ? 700 : 1500);
    if (process.env.END_NO_COUNTS) {
      // Look E with no counts endpoint (production today): the designed no-number
      // state of the same page, held 5 s at the end of the clip.
      await page.goto(`${SITE}/waitlist?city=${signup.city}&src=${signup.src}${look}&counts=off`);
      await page.locator('input[name="city_slug"]').first().waitFor({ state: "attached" });
      await pause(5000);
    }
  }

  if (!LOOK) {
    await page.goto(`${MOCK}/counts-view`);
    await page.locator("table").first().waitFor();
    await pause(2500);
    await page.mouse.wheel(0, 700);
    await pause(1500);
  }
  if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);

  const video = page.video();
  await context.close();
  const recorded = await video.path();
  renameSync(recorded, join(OUT_DIR, `${profile.name}.webm`));
  console.log(`RECORDED ${profile.name}.webm`);
}

await browser.close();
