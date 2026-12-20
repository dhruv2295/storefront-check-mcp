import type { Report } from "./model.js";

function quote(value: string) {
  // Spreadsheet apps can mistake a product name for a formula.
  const safe = /^[=+@-]/.test(value.trimStart()) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function toCsv(report: Report) {
  const rows = [
    ["app_id", "country", "status", "app_name", "version", "target_version",
      "exact_match", "released_at_utc", "checked_at_utc", "store_url", "error"],
    ...report.rows.map(row => {
      const listing = row.status === "listed" ? row : null;
      return [report.appId, row.country, row.status, listing?.name ?? "", listing?.version ?? "",
        report.targetVersion ?? "", String(listing?.matchesTarget ?? ""), listing?.releasedAt ?? "",
        row.checkedAt, listing?.url ?? "", row.status === "unknown" ? row.reason : ""];
    }),
  ];
  return rows.map(row => row.map(quote).join(",")).join("\r\n") + "\r\n";
}
