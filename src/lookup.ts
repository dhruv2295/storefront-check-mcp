import { requestSchema, type CheckRequest, type Report, type Row } from "./model.js";
import { versionPattern } from "./markets.js";

type Observation = Exclude<Row, { status: "listed" }> |
  Omit<Extract<Row, { status: "listed" }>, "matchesTarget">;

const minute = 60_000;
const ttl = 5 * minute;
const budget = 18;

function expectedLink(value: unknown, country: string, id: string) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    if (url.origin !== "https://apps.apple.com" || url.username || url.password) return false;
    const match = /^\/([a-z]{2})\/app\/(?:[^/]+\/)?id(\d+)\/?$/i.exec(url.pathname);
    return match?.[1]?.toUpperCase() === country && match[2] === id;
  } catch {
    return false;
  }
}

function readListing(data: unknown, id: string, country: string, checkedAt: string): Observation {
  const base = { country, checkedAt };
  const invalid = { ...base, status: "unknown" as const, reason: "Could not verify the listing." };
  if (!data || typeof data !== "object" || !("results" in data) ||
      !("resultCount" in data) || !Array.isArray(data.results)) return invalid;
  if (data.resultCount === 0 && data.results.length === 0) return { ...base, status: "no_listing" };
  if (data.resultCount !== 1 || data.results.length !== 1) return invalid;

  const app = data.results[0];
  if (!app || app.wrapperType !== "software" || app.kind !== "software" ||
      app.trackId !== Number(id) || !expectedLink(app.trackViewUrl, country, id) ||
      typeof app.version !== "string" || !versionPattern.test(app.version) || app.version.length > 32 ||
      typeof app.trackName !== "string" || !app.trackName.trim()) return invalid;

  const date = app.currentVersionReleaseDate;
  return {
    ...base,
    status: "listed",
    name: app.trackName.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 100),
    version: app.version,
    url: `https://apps.apple.com/${country.toLowerCase()}/app/id${id}`,
    releasedAt: typeof date === "string" && Number.isFinite(Date.parse(date))
      ? new Date(date).toISOString() : null,
  };
}

// Share only public observations. Two people may check the same app against different releases.
export function createChecker({ fetcher = fetch, now = Date.now }: {
  fetcher?: typeof fetch; now?: () => number;
} = {}) {
  const cache = new Map<string, { expires: number; value: Observation }>();
  const pending = new Map<string, Promise<Observation>>();
  const calls: number[] = [];

  async function lookup(id: string, country: string): Promise<Observation> {
    const key = `${id}:${country}`;
    const start = now();
    for (const [k, entry] of cache) if (entry.expires <= start) cache.delete(k);
    const cached = cache.get(key);
    if (cached) return cached.value;
    const inflight = pending.get(key);
    if (inflight) return inflight;

    const failed = (reason: string): Observation => ({
      country, checkedAt: new Date(now()).toISOString(), status: "unknown", reason,
    });
    while (calls.length && calls[0]! <= start - minute) calls.shift();
    if (calls.length >= budget) return failed("Lookup limit reached. Try again in a minute.");
    calls.push(start);

    async function load(): Promise<Observation> {
      const url = new URL("https://itunes.apple.com/lookup");
      url.searchParams.set("id", id);
      url.searchParams.set("country", country.toLowerCase());
      try {
        const response = await fetcher(url, { signal: AbortSignal.timeout(6500), redirect: "error" });
        if (!response.ok) return failed(response.status === 429
          ? "Apple asked us to slow down. Try again in a minute."
          : "Apple could not return the listing. Try again later.");
        const value = readListing(await response.json(), id, country, new Date(now()).toISOString());
        if (value.status !== "unknown") cache.set(key, { expires: now() + ttl, value });
        return value;
      } catch {
        return failed("Apple did not return a usable response. Try again later.");
      }
    }

    const work = load().finally(() => pending.delete(key));
    pending.set(key, work);
    return work;
  }

  return async (input: CheckRequest): Promise<Report> => {
    const { appId, countries, targetVersion } = requestSchema.parse(input);
    const unique = new Set(countries.map(code => code.toUpperCase()));
    const rows = await Promise.all([...unique].map(async country => {
      const result = await lookup(appId, country);
      return result.status === "listed"
        ? { ...result, matchesTarget: targetVersion ? result.version === targetVersion : null }
        : { ...result };
    }));
    return { appId, targetVersion: targetVersion ?? null, rows };
  };
}
