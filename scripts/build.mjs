import { build } from "esbuild";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

await Promise.all(["dist", "generated"].map(dir => mkdir(dir, { recursive: true })));
const config = {
  bundle: true, minify: true, platform: "browser", target: "es2022", format: "iife",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
};
await Promise.all(["index.html", "style.css", "icon.svg"].map(file =>
  copyFile("web/" + file, "dist/" + file)
));
await build({ ...config, entryPoints: ["web/site.tsx"], outfile: "dist/site.js" });
const widget = await build({ ...config, entryPoints: ["web/widget.tsx"], write: false });
const script = widget.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = await readFile("web/style.css", "utf8");
const html = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Storefront Check</title><style>${css}</style></head>
<body class="widget"><div id="app">Checking listings…</div><script>${script}</script></body></html>`;
await writeFile("generated/widget.html", html);
