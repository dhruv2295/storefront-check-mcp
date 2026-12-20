import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { handler } from "../src/http.js";
import { makeServer } from "../src/connector.js";
import { createChecker } from "../src/lookup.js";
import { reportSchema } from "../src/model.js";
import { toCsv } from "../src/csv.js";

const appId = "123456789";

test("discover, compare, and read the widget using a real HTTP client", async t => {
  const html = readFileSync("generated/widget.html", "utf8");
  const check = createChecker({ fetcher: async url => {
    const country = new URL(String(url)).searchParams.get("country");
    if (country === "gb") return Response.json({ resultCount: 0, results: [] });
    if (country === "in") return new Response(null, { status: 503 });
    return Response.json({ resultCount: 1, results: [{
      kind: "software", wrapperType: "software", trackName: "Pocket Atlas", trackId: Number(appId),
      version: "1.10", trackViewUrl: `https://apps.apple.com/us/app/id${appId}`,
    }] });
  } });
  const http = createServer(handler(() => makeServer(check, html)));
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  t.after(() => { http.close(); });
  const address = http.address();
  assert.ok(address && typeof address === "object");
  const url = new URL(`http://127.0.0.1:${address.port}/mcp`);
  const client = new Client({ name: "test", version: "1.0" });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(url));
  const { tools } = await client.listTools();
  assert.equal(tools.length, 1);
  assert.equal(tools[0]?.annotations?.readOnlyHint, true);
  const name = tools[0]!.name;
  const uri = (tools[0]?._meta?.ui as {resourceUri: string}).resourceUri;
  const { resources } = await client.listResources();
  assert.equal(resources[0]?.uri, uri);
  const { contents } = await client.readResource({ uri });
  assert.ok(contents[0] && "text" in contents[0]);
  assert.equal(contents[0].mimeType, "text/html;profile=mcp-app");
  assert.equal(contents[0].text, html);

  const result = await client.callTool({ name, arguments: {
    appId, countries: ["US", "GB", "IN"], targetVersion: "1.1",
  } });
  const report = reportSchema.parse(result.structuredContent);
  assert.deepEqual(report.rows.map(row => row.status), ["listed", "no_listing", "unknown"]);
  const text = JSON.stringify(result.content);
  assert.match(text, /1\.10 \(different\)/);
  assert.match(text, /no listing/);
  assert.match(text, /unknown/);
  const invalid = await client.callTool({ name, arguments: { appId, countries: ["UK"] } });
  assert.equal(invalid.isError, true);
  assert.equal((await fetch(url)).status, 405);
  assert.equal((await fetch(url, { method: "POST", headers: { origin: "https://example.org" } })).status, 403);
  assert.equal((await fetch(url, { method: "POST", headers: { "content-type": "application/json" },
    body: "x".repeat(70000) })).status, 413);
});

test("CSV quotes product titles and protects spreadsheet cells", () => {
  const csv = toCsv({ appId, targetVersion: null, rows: [{
    country: "US", status: "listed", checkedAt: "2026-01-01T00:00:00.000Z",
    matchesTarget: null, releasedAt: null, name: '=Atlas, "pocket"', version: "1.10",
    url: `https://apps.apple.com/us/app/id${appId}`,
  }] });
  assert.ok(csv.includes(`"'=Atlas, ""pocket""","1.10"`));
});
