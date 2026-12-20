import { z } from "zod";
import { idPattern, markets, maxMarkets, versionPattern } from "./markets.js";

export const requestSchema = z.strictObject({
  appId: z.string().regex(idPattern, "Use the numeric App Store ID, without the id prefix.")
    .describe("Numeric App Store ID as a string, e.g. 324715238. Extract it from an apps.apple.com link."),
  countries: z.array(z.string().regex(/^[a-zA-Z]{2}$/).refine(
    code => markets.has(code.toUpperCase()), "Use a supported two-letter storefront code, e.g. GB for the UK."
  )).min(1).max(maxMarkets).describe("One to five storefronts, using ISO country codes. Use GB for the UK."),
  targetVersion: z.string().max(32).regex(versionPattern, "Use a version number such as 3.2.1.")
    .optional().describe("Optional exact public version string. 3.2 and 3.2.0 are different."),
});

const common = {
  country: z.string(),
  checkedAt: z.iso.datetime(),
};

const rowSchema = z.discriminatedUnion("status", [
  z.object({
    ...common, status: z.literal("listed"), version: z.string(), name: z.string(),
    url: z.url(), releasedAt: z.iso.datetime().nullable(), matchesTarget: z.boolean().nullable(),
  }),
  z.object({ ...common, status: z.literal("no_listing") }),
  z.object({ ...common, status: z.literal("unknown"), reason: z.string() }),
]);

export const reportSchema = z.object({
  appId: z.string(),
  targetVersion: z.string().nullable(),
  rows: z.array(rowSchema),
});

export type CheckRequest = z.infer<typeof requestSchema>;
export type Report = z.infer<typeof reportSchema>;
export type Row = Report["rows"][number];
