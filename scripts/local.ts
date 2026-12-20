import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import handler from "../api/mcp.js";

const port = Number(process.env.PORT ?? 3100);
const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css"]],
  ["/site.js", ["site.js", "text/javascript"]],
  ["/icon.svg", ["icon.svg", "image/svg+xml"]],
]);

createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
  if (path === "/mcp") return handler(req, res);
  const file = files.get(path);
  if (!file) { res.writeHead(404).end(); return; }
  res.setHeader("Content-Type", file[1]!);
  res.end(await readFile(`dist/${file[0]}`));
}).listen(port, "127.0.0.1", () => console.log(`Open http://127.0.0.1:${port}`));
