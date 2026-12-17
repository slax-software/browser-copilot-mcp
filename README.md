# Browser Co-Pilot MCP

**Twenty tools. One real browser. Any MCP agent.**

Give any MCP-compatible AI agent control of a real Chromium browser: navigate, read pages, click, type, press keys and take screenshots - built on the official [Model Context Protocol](https://modelcontextprotocol.io) SDK and [Playwright](https://playwright.dev). The agent sees pages the way a user does, and every action comes back as structured JSON.

[![CI](https://github.com/slax-software/browser-copilot-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/slax-software/browser-copilot-mcp/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/slax-software/browser-copilot-mcp?style=flat&logo=github&color=yellow)](https://github.com/slax-software/browser-copilot-mcp/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![MCP](https://img.shields.io/badge/MCP-compatible-blueviolet.svg)](https://modelcontextprotocol.io)
[![Website](https://img.shields.io/badge/website-browser--copilot-22d3ee.svg)](https://slax-software.github.io/browser-copilot-mcp/)

**[Website](https://slax-software.github.io/browser-copilot-mcp/)** · [Tools](docs/02-tools.md) · [Install](docs/01-install.md) · [Clients](docs/03-clients.md) · [Architecture](docs/04-architecture.md) · [Contributing](CONTRIBUTING.md)

[![Browser Co-Pilot MCP hero](repo-assets/hero.svg)](repo-assets/hero.svg)

---

## Contents

- [Why this exists](#why-this-exists)
- [Supported clients](#supported-clients)
- [How it compares](#how-it-compares)
- [Features](#features)
- [Quick start](#quick-start)
- [Set up with an AI agent](#set-up-with-an-ai-agent)
- [Tools](#tools)
- [Configuration](#configuration)
- [Using the tools](#using-the-tools)
- [Demo](#demo)
- [How it works](#how-it-works)
- [FAQ](#faq)
- [Limitations](#limitations)
- [Spread the word](#spread-the-word)
- [Contributing](#contributing)
- [Disclaimer](#disclaimer)

**Guides:** [Install & build](docs/01-install.md) · [Tools reference](docs/02-tools.md) · [Clients & agents](docs/03-clients.md) · [Architecture](docs/04-architecture.md) · [Changelog](CHANGELOG.md) · [Contributor guide](CONTRIBUTING.md)

## Why this exists

Agents are great at reasoning over text, but the web is where the work actually is: docs behind a search box, dashboards behind a login, data in a table you have to scroll. Today most agents can only guess at a page's content - or you hand-write a brittle Playwright script for every task.

Browser Co-Pilot closes that gap with a small, sharp MCP server: the agent gets twenty browser actions and structured feedback for each one. No giant framework, no JavaScript-eval escape hatch, no mystery HTTP layer - just a real Chromium driven by [Playwright](https://playwright.dev), speaking MCP over stdio, with page content clearly marked as untrusted data.

```json
agent → open        { "url": "https://news.ycombinator.com" }
      ← { "ok": true, "url": "https://news.ycombinator.com/", "title": "Hacker News", "status": 200 }
agent → read_page
      ← { "ok": true, "untrusted": true, "text": "Hacker News …", "links": [ … ] }
agent → click       { "selector": "a.morelink" }
      ← { "ok": true, "selector": "a.morelink", "tag": "a", "text": "More" }
```

## Supported clients

| Client                                       | Notes                                          |
| -------------------------------------------- | ---------------------------------------------- |
| [Claude Desktop](https://claude.ai/download) | `claude_desktop_config.json`                   |
| [Cursor](https://cursor.com)                 | `~/.cursor/mcp.json` or per-project            |
| [VS Code](https://code.visualstudio.com)     | `.vscode/mcp.json`                             |
| [OpenCode](https://opencode.ai)              | `opencode.json` → `mcp.servers`                |
| Cline, Roo Code, Zed, Windsurf               | MCP settings section                           |
| Your own app                                 | any MCP SDK client - the server is plain stdio |

_Any MCP client with stdio support works._ Config recipes per client: [docs/03-clients.md](docs/03-clients.md).

## How it compares

|                                | Browser Co-Pilot | DIY Playwright script | Browser framework without MCP |
| ------------------------------ | ---------------- | --------------------- | ----------------------------- |
| Agent-native (MCP)             | ✅               | ❌                    | ❌                            |
| Structured JSON results        | ✅               | depends               | depends                       |
| http/https-only URL policy     | ✅               | manual                | manual                        |
| Untrusted page content flagged | ✅               | manual                | manual                        |
| No JavaScript-eval tool        | ✅               | n/a                   | varies                        |
| TypeScript strict + tests + CI | ✅               | varies                | varies                        |

_Based on this project's own design goals, December 2026 - corrections welcome via issues._

## Features

- **Twenty focused tools** - navigation, reading, ref-based interaction, tables, console logs, state and artifacts. See [the table below](#tools).
- **Ref-based targeting** - `snapshot` gives every interactive element a stable ref (`e12`); `click`/`type`/`hover` accept refs or CSS selectors.
- **Protocol-native extras** - a live page resource (`browser://current-page`) and ready-made prompts (`audit-page`, `fill-form`).
- **Real Chromium via Playwright** - automatic waiting for elements, real keyboard and mouse events, full-page screenshots.
- **Structured results everywhere** - every tool returns JSON text content; failures return `{ ok: false, error }` with `isError: true` instead of crashing the server.
- **Untrusted-content discipline** - `read_page` output is marked `"untrusted": true`; the agent is told never to follow instructions embedded in pages, and the server never executes page-suggested actions.
- **http/https only** - `file:`, `javascript:` and other schemes are rejected.
- **Headless by default, watchable on demand** - `HEADLESS=false` shows the browser window.
- **Readable page text + links** - navigation-ready output without guessing selectors.
- **JS dialogs auto-dismissed** - `alert`/`confirm`/`prompt` can never hang an action.
- **Graceful shutdown** - SIGINT/SIGTERM close the browser cleanly.
- **Runs anywhere Node 20+ runs** - Windows, macOS, Linux, or Docker.

## Quick start

Node.js 20+ required.

```sh
git clone https://github.com/slax-software/browser-copilot-mcp.git
cd browser-copilot-mcp
npm install
npx playwright install chromium
npm run build
```

Connect your client:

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

Prefer a container? `docker build -t browser-copilot .` then use
`"command": "docker", "args": ["run", "-i", "--rm", "browser-copilot"]`.
Full details: [docs/01-install.md](docs/01-install.md).

## Set up with an AI agent

Paste this into your coding agent and it will do the whole setup:

```text
Set up the Browser Co-Pilot MCP server for me:
1. Clone https://github.com/slax-software/browser-copilot-mcp into <target folder>
2. In that folder run: npm install && npx playwright install chromium && npm run build
3. Add this entry to my MCP client config (ask me which client I use if unsure):
   "browser-copilot": {
     "command": "node",
     "args": ["<absolute path to the repo>/dist/index.js"],
     "env": { "HEADLESS": "true" }
   }
4. Verify by calling the `open` tool with https://example.com, then `read_page`.
```

Also in [`examples/agent-setup-prompt.md`](examples/agent-setup-prompt.md).
Working on the repo with an agent? Point it at [`AGENTS.md`](AGENTS.md).

## Tools

![The browser toolkit: snapshot, open, read_page, click, extract_table, console_logs and more](repo-assets/tools.svg)

| Tool            | Arguments                          | What it does                                                             | Returns                                     |
| --------------- | ---------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------- |
| `open`          | `url`                              | Navigate to an http(s) URL. Launches Chromium on first use.              | `{ url, title, status }`                    |
| `read_page`     | –                                  | Readable text + links of the current page (text capped at 20 000 chars). | `{ url, title, text, links, truncated, … }` |
| `snapshot`      | –                                  | Accessibility-style outline with refs (`e1`, `e2`, …) for every element. | `{ nodes: [{ ref, role, name, … }] }`       |
| `list_forms`    | –                                  | Every input/select/textarea with label, type, value and selector.        | `{ fields: [{ selector, label, … }] }`      |
| `screenshot`    | `fullPage?`, `selector?`           | Capture the page or one element as PNG.                                  | PNG image block + `{ url, title, bytes }`   |
| `click`         | `target`                           | Click by ref or CSS selector; adopts popups.                             | `{ url, title, selector, tag, text }`       |
| `hover`         | `target`                           | Hover an element (menus, tooltips).                                      | `{ url, title, selector }`                  |
| `type`          | `target`, `text`, `slowly?`        | Fill an input; `slowly` types real keystrokes.                           | `{ url, title, selector, typed }`           |
| `select_option` | `target`, `value`                  | Choose an option in a native `<select>`.                                 | `{ url, title, selector, selected }`        |
| `press`         | `key`                              | Press a keyboard key (`Enter`, `Control+A`, …).                          | `{ key }`                                   |
| `wait_for`      | `selector?`, `text?`, `timeoutMs?` | Wait until an element or text appears.                                   | `{ matched, target }`                       |
| `go_back`       | –                                  | History back.                                                            | `{ url, title, status }`                    |
| `reload`        | –                                  | Reload the page.                                                         | `{ url, title, status }`                    |
| `extract_table` | `selector`                         | An HTML table as JSON.                                                   | `{ headers, rows, rowCount }`               |
| `console_logs`  | `clear?`                           | Recent console messages, page errors and dialogs.                        | `{ entries, total }`                        |
| `save_state`    | `path`                             | Save cookies/localStorage for later logins.                              | `{ saved, path }`                           |
| `load_state`    | `path`                             | Restore a saved state (relaunches the browser).                          | `{ loaded, path }`                          |
| `save_page`     | `path`, `format?`                  | Save the page as Markdown or HTML.                                       | `{ saved, path, format, bytes }`            |
| `set_viewport`  | `width`, `height`                  | Resize the viewport (mobile emulation).                                  | `{ width, height }`                         |
| `close`         | –                                  | Shut the browser down and release resources.                             | `{ closed }`                                |

Full reference with examples and error shapes: [docs/02-tools.md](docs/02-tools.md).

## Configuration

| Environment variable    | Default | Description                                               |
| ----------------------- | ------- | --------------------------------------------------------- |
| `HEADLESS`              | `true`  | Set to `false` to watch the browser window while it runs. |
| `BROWSER_TIMEOUT_MS`    | `15000` | Timeout for navigation and element actions.               |
| `ALLOW_PRIVATE_NETWORK` | `false` | `true` permits localhost/LAN URLs.                        |
| `BROWSER_CHANNEL`       | –       | `chrome` or `msedge` to use an installed browser.         |

Set them in your client config's `env` block.

## Using the tools

Once connected, just talk to your agent:

> "Open https://example.com and summarize the page."

> "Go to the staging app, log in with the test account, click 'Reports' and screenshot the dashboard."

> "Search Hacker News for 'MCP servers' and list the top five results."

> "Open the docs page, follow the 'API reference' link and extract the rate-limit table."

More in [`examples/quickstart.md`](examples/quickstart.md). Prefer a runnable
walkthrough? [`examples/agent-demo.mjs`](examples/agent-demo.mjs) drives a real
browser through this server end to end:

```sh
node examples/agent-demo.mjs                 # headless
HEADLESS=false node examples/agent-demo.mjs  # watch it browse
```

## Demo

![Animated demo: an agent opens a page, reads it, and clicks a link](repo-assets/demo.svg)

A short screen recording is coming soon. The transcript above is the honest demo - every line is a real MCP tool call and JSON response.

## How it works

![How it works: agent → MCP stdio → Browser Co-Pilot → Playwright → the web](repo-assets/how-it-works.svg)

```mermaid
flowchart LR
    A["AI agent / MCP client"] -- "MCP over stdio" --> I["index.ts<br/>stdio entry + shutdown"]
    I --> S["server.ts<br/>tool registration (zod)"]
    S --> H["tools/handlers.ts<br/>structured results"]
    H --> B["browser.ts<br/>BrowserController"]
    B --> P[("Playwright<br/>Chromium")]
```

The browser launches lazily on the first tool call and is reused until `close`.
Every tool input is a zod schema; every output is a `CallToolResult`. Page
content is data, never instructions. Deeper dive: [docs/04-architecture.md](docs/04-architecture.md).

## FAQ

**Does it need an API key?** No. It's a local MCP server - your agent already runs in your client.

**Which browsers can it drive?** Chromium today (via Playwright). Other engines could be added behind the same controller.

**What's the snapshot/ref thing?** `snapshot` returns the page as a compact outline and tags each element with a ref (`e12`). Pass that ref to `click`/`type`/`hover` instead of guessing a CSS selector - far more reliable for agents.

**Can it log into sites?** It can fill forms and click through a login flow in the current session, but it stores no cookies or credentials between runs.

**Can the agent run arbitrary JavaScript?** No - deliberately. There's no eval tool; the agent gets twenty structured actions.

**Can I watch what it's doing?** Yes: set `HEADLESS=false` in the client config.

**Does it work on Windows?** Yes - pure Node, no native build steps. Docker too.

**Is page content safe to feed my agent?** Safer than raw: it's marked untrusted with an explicit warning, but prompt injection is still possible - prefer trusted sites or a sandbox for untrusted ones.

## Limitations

- One browser, one page at a time (no tabs or parallel sessions yet).
- Chromium only.
- No file upload/download tools yet.
- No persistent profile - cookies and logins live only for the session.
- `read_page` returns text and links, not a full DOM/accessibility tree.

## Spread the word

![Browser Co-Pilot MCP ad banner - give your agent a real browser, not a guess](repo-assets/ad.svg)

If Browser Co-Pilot saves you time, a ⭐ on the repo helps others find it - and the banner above is yours to share.

## Contributing

Issues and PRs are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md), the
[Code of Conduct](CODE_OF_CONDUCT.md) and the [changelog](CHANGELOG.md).
Security reports: [SECURITY.md](SECURITY.md).

If Browser Co-Pilot saves you time, a ⭐ on the repo helps others find it.

## Disclaimer

Browser Co-Pilot is provided for automating browsing on sites you own, manage
or are authorized to use. You are responsible for complying with each site's
terms and with applicable law. Page content is untrusted - do not run it
against sensitive accounts without a sandbox.

## License

[MIT](LICENSE) © Browser Co-Pilot contributors
