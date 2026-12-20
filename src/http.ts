import type { IncomingMessage, ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const maxBytes = 64 * 1024;

function allowedOrigin(req: IncomingMessage) {
  const { host, origin } = req.headers;
  if (!host) return false;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  if (!process.env.VERCEL && !local) return false;
  if (!origin) return true;
  return origin === `${local ? "http" : "https"}://${host}`
    || origin === "https://chatgpt.com" || origin === "https://claude.ai";
}

async function parseBody(req: IncomingMessage & { body?: unknown }) {
  if (Number(req.headers["content-length"]) > maxBytes) throw new RangeError();
  if (req.body !== undefined) {
    if (Buffer.byteLength(JSON.stringify(req.body)) > maxBytes) throw new RangeError();
    return req.body;
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new RangeError();
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

export function handler(createServer: () => McpServer) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    const fail = (code: number, body: string) => {
      res.writeHead(code, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(body);
    };
    if (!allowedOrigin(req)) return fail(403, "Unrecognized host or origin.");
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return fail(405, "This is a Streamable HTTP MCP endpoint. Open / to try the app in a browser.");
    }
    if (req.headers["content-type"]?.split(";")[0]?.trim() !== "application/json") {
      return fail(415, "Expected application/json.");
    }
    let body: unknown;
    try {
      body = await parseBody(req);
    } catch (error) {
      if (error instanceof RangeError) return fail(413, "Request too large.");
      return fail(400, "Invalid JSON.");
    }
    if (!body || Array.isArray(body) || typeof body !== "object") {
      return fail(400, "Send one JSON-RPC message per request.");
    }

    const server = createServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } finally {
      await server.close();
    }
  };
}
