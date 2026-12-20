import { useState } from "react";
import type { App } from "@modelcontextprotocol/ext-apps";
import type { Report, Row } from "../src/model.js";
import { toCsv } from "../src/csv.js";

const names = new Intl.DisplayNames(["en"], { type: "region" });
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function describe(report: Report) {
  const listed = report.rows.filter(row => row.status === "listed");
  const missing = report.rows.filter(row => row.status === "no_listing").length;
  const unknown = report.rows.length - listed.length - missing;
  const matches = listed.filter(row => row.matchesTarget).length;
  const different = listed.length - matches;
  const versions = new Set(listed.map(row => row.version));
  const parts = [];
  if (report.targetVersion) {
    parts.push(`Target ${report.targetVersion}`);
    if (matches) parts.push(`${matches} exact ${matches === 1 ? "match" : "matches"}`);
    if (different) parts.push(`${different} different`);
  } else if (listed.length) {
    parts.push(`${listed.length} listed`);
    if (versions.size > 1) parts.push(`${versions.size} versions`);
  }
  if (missing) parts.push(`${missing} without a listing`);
  if (unknown) parts.push(`${unknown} unknown`);
  return parts.join(" · ");
}

function status(row: Row) {
  if (row.status === "unknown") return "Unknown";
  if (row.status === "no_listing") return "No listing returned";
  if (row.matchesTarget === null) return "Listed";
  return row.matchesTarget ? "Exact match" : "Different";
}

function download(file: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function Comparison({ report, host }: { report: Report; host?: App }) {
  const [notice, setNotice] = useState("");
  const first = report.rows.find(row => row.status === "listed");
  const summary = describe(report);

  async function exportCsv() {
    const file = `storefronts-${report.appId}.csv`;
    const text = toCsv(report);
    setNotice("");
    if (!host) return download(file, text);
    try {
      const result = await host.downloadFile({
        contents: [{ type: "resource", resource: { uri: "file:///" + file, mimeType: "text/csv", text } }],
      });
      if (result.isError) setNotice("Download cancelled.");
    } catch {
      setNotice("This chat could not save the file.");
    }
  }

  return <section className="results" aria-label="Public listings">
    <div className="resultHeading">
      <div>
        <h2>{first?.name ?? `App ${report.appId}`}</h2>
        <p role="status">{summary}</p>
      </div>
      {(!host || host.getHostCapabilities()?.downloadFile) &&
        <button type="button" className="secondary" onClick={exportCsv}>Save CSV</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    <table>
      <thead><tr><th>Storefront</th><th>Version</th><th className="release">Released</th><th>Result</th></tr></thead>
      <tbody>{report.rows.map(row => {
        const listing = row.status === "listed" ? row : null;
        const ok = listing && listing.matchesTarget !== false;
        const name = names.of(row.country);
        return <tr key={row.country}>
          <th scope="row">
            {listing
              ? <a href={listing.url} rel="noopener noreferrer" target="_blank" onClick={event => {
                  if (!host?.getHostCapabilities()?.openLinks) return;
                  event.preventDefault();
                  host.openLink({ url: listing.url }).then(r => {
                    if (r.isError) setNotice("The link could not open in this chat.");
                  }).catch(() => setNotice("The link could not open in this chat."));
                }}>{name}<span className="arrow" aria-hidden="true">↗</span></a>
              : name}
            {listing && listing.name !== first?.name && <small>{listing.name}</small>}
          </th>
          <td className="number">{listing?.version ?? "—"}</td>
          <td className="release">{listing?.releasedAt ? date.format(new Date(listing.releasedAt)) : "—"}</td>
          <td className={ok ? "pass" : "check"}>
            <span className="result">{status(row)}</span>
            {row.status === "unknown" && <small>{row.reason}</small>}
          </td>
        </tr>;
      })}</tbody>
    </table>
    <p className="footnote">
      Apple Lookup · Checked {Array.from(new Set(report.rows.map(r => clock.format(new Date(r.checkedAt))))).sort().join(", ")} UTC.
      Listings can lag behind releases. Automatic updates may roll out in phases.
    </p>
  </section>;
}
