import { useState, type FormEvent } from "react";
import { z } from "zod";
import { createRoot } from "react-dom/client";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { appIdFrom, markets, maxMarkets, versionPattern } from "../src/markets.js";
import { reportSchema, type CheckRequest, type Report } from "../src/model.js";
import { Comparison } from "./Comparison.js";

z.config({ jitless: true });

const endpoint = new URL("/mcp", window.location.origin);
const source = "https://github.com/dhruv2295/storefront-check-mcp";
const example = "324715238";

async function check(input: CheckRequest) {
  const client = new Client({ name: "storefront-check-web", version: "1.0.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(endpoint));
    const result = await client.callTool({ name: "check_storefronts", arguments: input });
    if (result.isError) throw new Error("Lookup failed");
    return reportSchema.parse(result.structuredContent);
  } finally {
    await client.close();
  }
}

function Site() {
  const [app, setApp] = useState(example);
  const [countries, setCountries] = useState("US, GB, IN");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState("");
  const [copyText, setCopyText] = useState("Copy URL");

  async function compare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const appId = appIdFrom(app);
    const codes = [...new Set(countries.trim().toUpperCase().split(/[,\s]+/).filter(Boolean))];
    const version = target.trim();
    setReport(undefined);
    if (!appId) return setError("Enter a numeric app ID or a link from apps.apple.com.");
    if (!codes.length || codes.length > maxMarkets) return setError("Choose one to five countries.");
    const unknown = codes.filter(code => !markets.has(code));
    if (unknown.length) return setError(`Check the country codes ${unknown.join(", ")}. Use two letters, such as GB for the UK.`);
    if (version && !versionPattern.test(version)) return setError("Enter a version like 3.2.1, or leave the target blank.");
    setBusy(true);
    setError("");
    try {
      setReport(await check({ appId, countries: codes, targetVersion: version || undefined }));
    } catch {
      setError("The connector didn’t respond. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(endpoint.href);
      setCopyText("Copied");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById("endpoint")!);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      setCopyText("Copy selection");
    }
    setTimeout(() => setCopyText("Copy URL"), 2200);
  }

  return <main className="site">
    <header>
      <h1><img src="/icon.svg" alt="" width="36" height="36" />Storefront Check</h1>
      <a className="source" href={source}>GitHub <span aria-hidden="true">↗</span></a>
    </header>
    <p className="intro">Compare the version Apple lists for an iOS app in up to five countries.</p>
    <form onSubmit={compare} onChange={() => { setError(""); setReport(undefined); }}>
      <fieldset disabled={busy}>
        <label className="appField">App Store link or ID
          <input value={app} maxLength={1024} onChange={e => setApp(e.target.value)} spellCheck={false}
            placeholder="apps.apple.com/…" autoComplete="off" />
        </label>
        <label>Countries
          <input value={countries} maxLength={40} onChange={e => setCountries(e.target.value)}
            autoCapitalize="characters" placeholder="US, GB, IN" spellCheck={false} />
        </label>
        <label>Target version
          <input value={target} maxLength={32} onChange={e => setTarget(e.target.value)}
            inputMode="text" placeholder="Optional" spellCheck={false} />
        </label>
        <button className="primary" type="submit">{busy ? "Checking…" : "Check listings"}</button>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      {!error && !report && <p className="helper" role="status">{busy ? "Looking up each storefront…" :
        app === example ? "Try Wikipedia with the example ID, or paste your own link." : "Use two-letter country codes. GB is the United Kingdom."}</p>}
    </form>
    {report && <Comparison report={report} />}
    <section className="connect">
      <h2>Use in ChatGPT or Claude</h2>
      <p>Add this URL as a custom MCP connector. Choose no authentication.</p>
      <div className="endpoint">
        <code id="endpoint">{endpoint.href}</code>
        <button type="button" className="secondary" onClick={copy} aria-live="polite">{copyText}</button>
      </div>
      <p className="example">“Which version of Wikipedia (ID 324715238) is listed in the US, UK and India?”</p>
      <a href={source + "#connect"}>Setup instructions <span aria-hidden="true">↗</span></a>
    </section>
    <footer>
      <details>
        <summary>Data source and privacy</summary>
        <p>The connector sends the public app ID and country codes to <a href="https://performance-partners.apple.com/search-api">Apple’s Lookup API</a>. It compares the target version on the server and caches public observations in memory for five minutes. It has no access to developer accounts or device data.</p>
        <p>Vercel hosts the service and may log request metadata. Your chat provider handles the conversation. Use only public app IDs and versions. This independent project has no affiliation with Apple.</p>
      </details>
    </footer>
  </main>;
}

createRoot(document.getElementById("app")!).render(<Site />);
