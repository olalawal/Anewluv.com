import assert from "node:assert/strict";
import { test } from "node:test";

import worker from "../worker/index.js";
import { waitlistViewPoint } from "../worker/waitlist-view.js";

function viewRequest(body, init = {}) {
  return new Request("https://anewluv.com/api/waitlist-view", {
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0", ...init.headers },
    method: init.method || "POST",
  });
}

function fakeDataset() {
  const points = [];
  return { points, writeDataPoint: (point) => points.push(point) };
}

test("a view ping becomes one data point with look, city and channel only", async () => {
  const WAITLIST_VIEWS = fakeDataset();
  const response = await worker.fetch(
    viewRequest({ look: "c", city: "missoula-mt", src: "X", email: "a@b.test" }),
    { WAITLIST_VIEWS },
  );
  assert.equal(response.status, 204);
  assert.deepEqual(WAITLIST_VIEWS.points, [
    { blobs: ["c", "missoula-mt", "x"], doubles: [1], indexes: ["c"] },
  ]);
});

test("unknown city counts as none, missing channel as direct; bad look is refused", () => {
  assert.deepEqual(waitlistViewPoint({ look: "a", city: "atlantis" }).blobs, ["a", "none", "direct"]);
  assert.equal(waitlistViewPoint({ look: "z", city: "missoula-mt" }), null);
  assert.equal(waitlistViewPoint(null), null);
});

test("without the dataset binding the ping is accepted and dropped", async () => {
  const response = await worker.fetch(viewRequest({ look: "c", city: "" }), {});
  assert.equal(response.status, 204);
});

test("GET, bad JSON, oversized bodies and crawlers write nothing", async () => {
  const WAITLIST_VIEWS = fakeDataset();
  const env = { WAITLIST_VIEWS };
  assert.equal((await worker.fetch(new Request("https://anewluv.com/api/waitlist-view"), env)).status, 405);
  assert.equal((await worker.fetch(viewRequest("{nope"), env)).status, 400);
  assert.equal((await worker.fetch(viewRequest("x".repeat(600)), env)).status, 400);
  const bot = viewRequest({ look: "c" }, { headers: { "user-agent": "Twitterbot/1.0" } });
  assert.equal((await worker.fetch(bot, env)).status, 204);
  assert.equal(WAITLIST_VIEWS.points.length, 0);
});
