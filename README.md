# Browser Co-Pilot MCP

> Give any MCP-compatible AI agent control of a real browser.

[![CI](https://github.com/slax-software/browser-copilot-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/slax-software/browser-copilot-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)

**Browser Co-Pilot** is a [Model Context Protocol](https://modelcontextprotocol.io) server
that gives AI agents a real Chromium browser to drive: navigate, read pages, click, type,
press keys, and take screenshots. It is built on the official MCP TypeScript SDK and
[Playwright](https://playwright.dev), so the agent sees pages exactly like a user would.

<!-- TODO: replace with a short demo GIF (e.g. recorded with `vhs` or `screen.toGif()`) -->

```
$ HEADLESS=false npm start
[browser-copilot] MCP server ready on stdio (headless=false)

agent → open        { "url": "https://news.ycombinator.com" }
      ← { "ok": true, "url": "https://news.ycombinator.com/", "title": "Hacker News", "status": 200 }
agent → read_page
      ← { "ok": true, "untrusted": true, "text": "Hacker News …", "truncated": false }
agent → click       { "selector": "a.morelink" }
      ← { "ok": true, "selector": "a.morelink", "tag": "a", "text": "More" }
agent → screenshot
      ← <image/png> 87 KB
```

## Features

| Tool         | Arguments          | What it does                                                | Returns                                      |
| ------------ | ------------------ | ----------------------------------------------------------- | -------------------------------------------- |
| `open`       | `url`              | Navigate to an http(s) URL. Launches Chromium on first use. | `{ url, title, status }`                     |
| `read_page`  | –                  | Readable text of the current page (capped at 20 000 chars). | `{ url, title, text, truncated, untrusted }` |
| `screenshot` | –                  | Capture the visible page as a PNG.                          | PNG image block + `{ url, title, bytes }`    |
| `click`      | `selector`         | Click the first element matching a CSS selector.            | `{ selector, tag, text }`                    |
| `type`       | `selector`, `text` | Fill an input/textarea matching a selector.                 | `{ selector, typed }`                        |
| `press`      | `key`              | Press a keyboard key (`Enter`, `Escape`, `Control+A`, …).   | `{ key }`                                    |
| `close`      | –                  | Shut the browser down and release resources.                | `{ closed }`                                 |

Every tool returns structured JSON text content. Failures come back as
`{ "ok": false, "error": "…" }` with `isError: true` instead of crashing the server.

## Requirements

- Node.js **20+**
- Chromium (installed in one command, see below)

## Install

```sh
git clone https://github.com/slax-software/browser-copilot-mcp.git
cd browser-copilot-mcp
npm install
npx playwright install chromium   # downloads the Chromium build Playwright drives
npm run build
```

## Connect it to your MCP client

Add this to your client's MCP config (Claude Desktop, Cursor, VS Code, OpenCode, …),
pointing at the built entry point:

```json
{
  "mcpServers": {
    "browser-copilot": {
      "command": "node",
      "args": ["/absolute/path/to/browser-copilot-mcp/dist/index.js"],
      "env": {
        "HEADLESS": "true"
      }
    }
  }
}
```

A ready-to-edit copy lives in [`examples/mcp-client-config.json`](examples/mcp-client-config.json).
The server speaks MCP over stdio, so any client that can spawn a process works.

## Configuration

| Environment variable | Default | Description                                               |
| -------------------- | ------- | --------------------------------------------------------- |
| `HEADLESS`           | `true`  | Set to `false` to watch the browser window while it runs. |
| `BROWSER_TIMEOUT_MS` | `15000` | Timeout for navigation and element actions.               |

## Usage examples

Once connected, just talk to your agent:

> "Open https://example.com and summarize the page."

> "Go to the staging app at https://staging.internal, log in with the test account,
> click 'Reports', and screenshot the dashboard."

> "Search Hacker News for 'MCP servers' and list the top five results."

The agent drives the browser through the tools above. See
[`examples/quickstart.md`](examples/quickstart.md) for a walkthrough.

## Security model

Browser control is powerful, so the server is deliberately conservative:

- **Only `http:` and `https:` URLs** are allowed. The agent cannot navigate to
  `file:`, `javascript:` or other local/dangerous schemes.
- **Page content is untrusted.** `read_page` output is returned as data, marked
  `"untrusted": true`, with a note reminding the agent never to follow instructions
  embedded in pages. This server never executes anything a page suggests.
- The browser runs **headless by default** and holds no cookies or credentials
  beyond the session lifetime.
- For untrusted sites, run it in a disposable container or VM.

## Development

```sh
npm run dev        # run the server from source (tsx)
npm test           # vitest suite
npm run lint       # eslint
npm run format     # prettier
npm run build      # compile to dist/
```

Project layout:

```
src/
  index.ts          # stdio entry point + graceful shutdown
  server.ts         # MCP server and tool registration
  browser.ts        # Playwright controller (lazy launch, URL policy)
  tools/handlers.ts # tool handlers, testable in isolation
  lib/result.ts     # structured JSON / error results
tests/              # vitest suites (mocked Playwright + in-memory MCP round trip)
examples/           # client config and quickstart
```

Contributions are welcome – see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Troubleshooting

| Symptom                               | Fix                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| `Executable doesn't exist … chromium` | Run `npx playwright install chromium`.                                                      |
| Missing system libraries on Linux     | Run `npx playwright install-deps chromium`.                                                 |
| `open` times out on a slow page       | Raise `BROWSER_TIMEOUT_MS` (e.g. `30000`).                                                  |
| Client shows the server but no tools  | Make sure `npm run build` ran and the path in your client config points at `dist/index.js`. |
| Windows: client can't find `node`     | Use the absolute path to `node.exe`, or `npx` with `-y browser-copilot-mcp` once published. |
| Want to watch it browse               | Set `HEADLESS=false` in the client config `env` block.                                      |

## License

[MIT](LICENSE)
