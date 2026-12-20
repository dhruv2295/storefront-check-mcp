# Storefront Check

Before you send a release announcement, check which iOS version Apple lists in each country. Paste an App Store link into the [web app](https://storefront-check-mcp.vercel.app) or use the same tool from a chat.

> Which version of Wikipedia (ID 324715238) is listed in the US, UK and India?

If you’re looking for a specific release, include its version number. The tool compares the exact text, so `3.2` and `3.2.0` count as different versions.

## Connect

Use this public Streamable HTTP endpoint with no sign-in.

```text
https://storefront-check-mcp.vercel.app/mcp
```

- In [ChatGPT Plugins](https://chatgpt.com/plugins), choose **Add custom MCP server**. Name it Storefront Check, enter the endpoint, review the permissions and create the plugin. [OpenAI setup guide](https://developers.openai.com/plugins/deploy/connect-chatgpt)
- In [Claude Connectors](https://claude.ai/customize/connectors), choose **Add custom connector**. Enter the endpoint and select **No sign-in**. [Claude setup guide](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)
- In Claude Code, run `claude mcp add --transport http storefront-check https://storefront-check-mcp.vercel.app/mcp`.

Your workspace may restrict custom connections. A client that supports MCP Apps can show the table in the conversation. Other clients get the versions, timestamps and store links as text. Save a CSV from the web app or a chat that supports file downloads.

## How to read a check

The server calls [Apple Lookup](https://performance-partners.apple.com/search-api) once per country and verifies the app ID and the storefront in the returned URL. It accepts up to five two-letter country codes per request. Use `GB` for the UK.

```json
{
  "name": "check_storefronts",
  "arguments": {
    "appId": "324715238",
    "countries": ["US", "GB", "IN"]
  }
}
```

Pass an optional `targetVersion` string to compare the listings.

| Result | Meaning |
| --- | --- |
| Listed | Apple returned a verified listing. With a target, the table shows **Exact match** or **Different**. |
| No listing returned | Apple returned an empty result for that app and country. Recheck the ID before assuming the app is unavailable. |
| Unknown | The request failed, reached a limit or returned data that could not be verified. The other countries still appear. |

Apple’s public data can lag. A listing alone cannot tell you which devices have received a [phased update](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/).

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm test
npm start
```

Open [the local app](http://127.0.0.1:3100). In another terminal, run `npm run smoke` to check the local MCP server with live Apple data. The nine tests in `npm test` use no external APIs.

The React example calls the same MCP endpoint as a desktop client. The in-chat view is a single bundled HTML resource. It gets results from the host and makes no network requests of its own.

## Data and limits

The connector sends only the public app ID and country code to Apple. The target version stays with the connector. Each server instance caches public observations for five minutes, shares simultaneous lookups and allows up to 18 upstream requests per minute. These limits apply separately to each running instance.

There’s no database or account linking. Vercel may log request metadata, and your chat provider handles your conversation. Use public release information only.

This independent sample was implemented and tested by Codex at the repository owner’s request.
