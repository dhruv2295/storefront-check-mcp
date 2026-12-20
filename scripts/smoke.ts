import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { reportSchema } from "../src/model.js";

const endpoint = new URL(process.argv[2] ?? "http://127.0.0.1:3100/mcp");
const client = new Client({ name: "storefront-check-smoke", version: "1.0.0" });
try {
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  const { tools } = await client.listTools();
  const tool = tools.find(t => t.name === "check_storefronts");
  assert.ok(tool && tool.annotations?.readOnlyHint);
  const { resourceUri } = tool._meta?.ui as { resourceUri: string };
  const { contents } = await client.readResource({ uri: resourceUri });
  assert.ok(contents[0] && "text" in contents[0]);
  assert.equal(contents[0].mimeType, "text/html;profile=mcp-app");
  assert.match(String(contents[0].text), /<title>Storefront Check<\/title>/);
  const result = await client.callTool({ name: tool.name, arguments: {
    appId: "324715238", countries: ["US", "GB", "IN"],
  } });
  const report = reportSchema.parse(result.structuredContent);
  console.table(report.rows);
  assert.equal(report.rows.length, 3);
  assert.ok(report.rows.some(row => row.status === "listed"), "No verified listing returned");
} finally {
  await client.close();
}
