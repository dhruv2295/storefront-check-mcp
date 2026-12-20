import assert from "node:assert/strict";
import test from "node:test";
import { createChecker } from "../src/lookup.js";
import { appIdFrom } from "../src/markets.js";
import { reportSchema } from "../src/model.js";

const request = { appId: "123456789", countries: ["GB"] };
const listing = {
  wrapperType: "software", kind: "software", trackId: Number(request.appId),
  trackName: "Pocket Atlas", version: "3.2.0",
  trackViewUrl: "https://apps.apple.com/gb/app/pocket-atlas/id123456789?uo=4",
  currentVersionReleaseDate: "2025-03-14T12:00:00Z",
};

function found(overrides: Partial<typeof listing> = {}) {
  return Response.json({ resultCount: 1, results: [{ ...listing, ...overrides }] });
}

test("accepts IDs and App Store links without forwarding query parameters", () => {
  assert.equal(appIdFrom(" 123456789 "), request.appId);
  assert.equal(appIdFrom(listing.trackViewUrl), request.appId);
  assert.equal(appIdFrom("https://apps.apple.com/app/id123456789/"), request.appId);
  for (const input of ["0", "id123", "https://example.org/app/id123", "https://apps.apple.com/gb/album/id123"]) {
    assert.equal(appIdFrom(input), undefined);
  }
});

test("rejects invalid lookups before sending any request", async () => {
  let calls = 0;
  const check = createChecker({ fetcher: async () => { calls++; return found(); } });
  for (const input of [
    { appId: "123&country=us" }, { countries: [] }, { countries: ["UK"] },
    { countries: ["US", "GB", "JP", "AU", "IN", "FR"] }, { targetVersion: "latest" },
  ]) {
    await assert.rejects(async () => check({ ...request, ...input }));
  }
  assert.equal(calls, 0);
});

test("keeps market order and isolates missing listings from failed requests", async () => {
  const urls: URL[] = [];
  const check = createChecker({ fetcher: async input => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    urls.push(url);
    switch (url.searchParams.get("country")) {
      case "gb": return found();
      case "us": return Response.json({ resultCount: 0, results: [] });
      default: throw new Error("offline");
    }
  } });
  const report = reportSchema.parse(await check({ ...request, countries: ["gb", "US", "GB", "in"] }));
  assert.deepEqual(report.rows.map(r => [r.country, r.status]), [
    ["GB", "listed"], ["US", "no_listing"], ["IN", "unknown"],
  ]);
  assert.equal(urls.length, 3);
  assert.deepEqual(urls.map(url => url.searchParams.get("country")).sort(), ["gb", "in", "us"]);
  for (const url of urls) {
    assert.equal(url.origin + url.pathname, "https://itunes.apple.com/lookup");
    assert.deepEqual([...url.searchParams.keys()].sort(), ["country", "id"]);
    assert.equal(url.searchParams.get("id"), request.appId);
  }
  const first = report.rows[0];
  assert.ok(first?.status === "listed");
  assert.equal(first.name, listing.trackName);
  assert.equal(first.version, listing.version);
  assert.equal(first.matchesTarget, null);
  assert.ok(first.releasedAt);
  assert.equal(Date.parse(first.releasedAt), Date.parse(listing.currentVersionReleaseDate));
  assert.equal(appIdFrom(first.url), request.appId);
});

test("requires the requested app and storefront even when Apple returns a result", async () => {
  for (const overrides of [
    { trackId: 987654321 }, { kind: "song" }, { wrapperType: "track" }, { version: "" },
    { trackName: "" }, { trackViewUrl: listing.trackViewUrl.replace("/gb/", "/us/") },
    { trackViewUrl: "https://apps.apple.com/gb/app/id987654321" },
    { trackViewUrl: "https://example.org/gb/app/id123456789" },
  ]) {
    const check = createChecker({ fetcher: async () => found(overrides) });
    assert.equal((await check(request)).rows[0]?.status, "unknown", JSON.stringify(overrides));
  }
});

test("retries failed or malformed responses and caches a confirmed empty result", async () => {
  const responses = [
    new Response(null, { status: 429 }), new Response("bad data"),
    Response.json({ resultCount: 1, results: [] }), Response.json({ resultCount: 0, results: [] }),
  ];
  const check = createChecker({ fetcher: async () => responses.shift() ?? found() });
  for (const status of ["unknown", "unknown", "unknown", "no_listing", "no_listing"]) {
    assert.equal((await check(request)).rows[0]?.status, status);
  }
});

test("shares a lookup across targets but compares exact version strings on each call", async () => {
  let time = Date.UTC(2025, 2, 15);
  let calls = 0;
  const check = createChecker({
    now: () => time,
    fetcher: async () => { calls++; return found({ currentVersionReleaseDate: undefined }); },
  });
  const results = await Promise.all(["3.2", "3.2.0"].map(targetVersion => check({ ...request, targetVersion })));
  for (const [index, result] of results.entries()) {
    const [row] = result.rows;
    assert.ok(row?.status === "listed");
    assert.equal(row.matchesTarget, index === 1);
    assert.equal(row.releasedAt, null);
  }
  assert.equal(calls, 1);
  time += 299_000;
  const cached = await check(request);
  assert.equal(cached.rows[0]?.checkedAt, results[0]?.rows[0]?.checkedAt);
  assert.equal(calls, 1);
  time += 2_000;
  await check(request);
  assert.equal(calls, 2);
});

test("limits upstream traffic and resumes after a minute", async () => {
  let time = Date.UTC(2025, 2, 15);
  let calls = 0;
  const check = createChecker({
    now: () => time,
    fetcher: async () => { calls++; return Response.json({ resultCount: 0, results: [] }); },
  });
  for (let id = 1; id <= 18; id++) await check({ ...request, appId: String(id) });
  assert.equal((await check(request)).rows[0]?.status, "unknown");
  assert.equal(calls, 18);
  time += 61_000;
  assert.equal((await check(request)).rows[0]?.status, "no_listing");
  assert.equal(calls, 19);
});
