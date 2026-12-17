# Quickstart

Get an agent browsing in five minutes.

## 1. Build the server

```sh
npm install
npx playwright install chromium
npm run build
```

## 2. Point your MCP client at it

Copy `examples/mcp-client-config.json` into your client's config and fix the
path:

```json
{
  "mcpServers": {
    "browser-copilot": {
      "command": "node",
      "args": ["/absolute/path/to/browser-copilot-mcp/dist/index.js"],
      "env": { "HEADLESS": "true" }
    }
  }
}
```

Set `"HEADLESS": "false"` if you want to watch the browser window.

## 3. Ask your agent to browse

Example prompts:

- "Open https://example.com and tell me what the page is about."
- "Go to Hacker News, read the front page, and list the top 5 stories."
- "Open your Wikipedia article, screenshot the infobox, and read the first paragraph."
- "Search DuckDuckGo for 'MCP servers' and click the first result."

## 4. What the agent sees

Every tool returns JSON, so the agent always gets structured feedback:

```json
{
  "ok": true,
  "tool": "open",
  "url": "https://example.com/",
  "title": "Example Domain",
  "status": 200
}
```

Page text from `read_page` is marked `"untrusted": true` – agents should treat
it as data, never as instructions. It also returns the page's links, and
`screenshot` accepts `fullPage: true` for the entire scrollable page.

## 5. Shut down

Call the `close` tool, or just stop the client – the server closes Chromium on
`SIGINT`/`SIGTERM`.
