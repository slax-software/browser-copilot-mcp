<div align="center">
  <img src="docs/assets/logo.svg" width="140" alt="Browser Co-Pilot logo" />

  <h1>Browser Co-Pilot MCP</h1>

  <p><strong>Give any MCP-compatible AI agent control of a real browser.</strong></p>

  <p>
    <a href="https://github.com/slax-software/browser-copilot-mcp/actions/workflows/ci.yml"><img src="https://github.com/slax-software/browser-copilot-mcp/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-yellow.svg" alt="License: MIT" /></a>
    <a href="package.json"><img src="https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg" alt="Node >= 20" /></a>
    <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs welcome" /></a>
    <a href="https://modelcontextprotocol.io"><img src="https://img.shields.io/badge/MCP-compatible-blueviolet.svg" alt="MCP" /></a>
  </p>

  <p>
    <a href="#quickstart">Quickstart</a> ·
    <a href="#set-up-with-an-ai-agent">Agent setup</a> ·
    <a href="#tools">Tools</a> ·
    <a href="#docker">Docker</a> ·
    <a href="#contributing">Contributing</a>
  </p>
</div>

---

**Browser Co-Pilot** is a [Model Context Protocol](https://modelcontextprotocol.io) server
that hands AI agents a real Chromium browser built on [Playwright](https://playwright.dev):
navigate, read pages, click, type, press keys and take screenshots - so an agent can
actually _use_ the web instead of guessing from text.

<!-- TODO: replace with a short demo GIF (record with `vhs` or similar) -->

```
$ HEADLESS=false npm start
[browser-copilot] MCP server ready on stdio (headless=false)

agent → open        { "url": "https://news.ycombinator.com" }
      ← { "ok": true, "url": "https://news.ycombinator.com/", "title": "Hacker News", "status": 200 }
agent → read_page
      ← { "ok": true, "untrusted": true, "text": "Hacker News …", "links": [ … ] }
agent → click       { "selector": "a.morelink" }
      ← { "ok": true, "selector": "a.morelink", "tag": "a", "text": "More" }
agent → screenshot
      ← <image/png> 87 KB
```

## Contents

- [Why Browser Co-Pilot?](#why-browser-co-pilot)
- [Quickstart](#quickstart)
- [Set up with an AI agent](#set-up-with-an-ai-agent)
- [Connect your MCP client](#connect-your-mcp-client)
- [Tools](#tools)
- [Configuration](#configuration)
- [Usage examples](#usage-examples)
- [Docker](#docker)
- [Development](#development)
- [Architecture](#architecture)
- [Security model](#security-model)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

## Why Browser Co-Pilot?

- **Any agent, any client** - plain MCP over stdio: Claude Desktop, Cursor, VS Code,
  OpenCode or your own SDK client.
- **Real browser, real pages** - Playwright-driven Chromium with automatic waiting,
  so clicks and typing behave like a human's.
- **Safe by design** - only `http(s)` navigation, page content flagged as untrusted,
  no arbitrary JavaScript evaluation.
- **Watchable** - headless by default; set `HEADLESS=false` to see it work.
- **Tiny surface** - seven tools, structured JSON everywhere, errors as data
  instead of crashes.

## Quickstart

Requires **Node.js 20+** ([.nvmrc](.nvmrc) included).

```sh
# 1. install
git clone https://github.com/slax-software/browser-copilot-mcp.git
cd browser-copilot-mcp
npm install
npx playwright install chromium

# 2. build
npm run build

# 3. connect (see the JSON below) and ask your agent to browse
```

> Prefer a container? See [Docker](#docker).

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

The same prompt lives in [`examples/agent-setup-prompt.md`](examples/agent-setup-prompt.md).
Contributing to the repo with an agent? Point it at [`AGENTS.md`](AGENTS.md) - it
documents the structure, conventions and security invariants.

## Connect your MCP client

Add the server to your client's MCP config:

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

A ready-to-edit copy is in [`examples/mcp-client-config.json`](examples/mcp-client-config.json).
Typical config locations:

| Client         | Where                                                  |
| -------------- | ------------------------------------------------------ |
| Claude Desktop | `claude_desktop_config.json` in the app data folder    |
| Cursor         | `~/.cursor/mcp.json` or `.cursor/mcp.json` per project |
| VS Code        | `.vscode/mcp.json` in the workspace                    |
| OpenCode       | `opencode.json` → `mcp.servers`                        |

## Tools

| Tool         | Arguments          | What it does                                                                    | Returns                                             |
| ------------ | ------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------- |
| `open`       | `url`              | Navigate to an http(s) URL. Launches Chromium on first use.                     | `{ url, title, status }`                            |
| `read_page`  | –                  | Readable text plus the links of the current page (text capped at 20 000 chars). | `{ url, title, text, links, truncated, untrusted }` |
| `screenshot` | `fullPage?`        | Capture the page (or the full scrollable page) as a PNG.                        | PNG image block + `{ url, title, bytes }`           |
| `click`      | `selector`         | Click the first element matching a CSS selector.                                | `{ selector, tag, text }`                           |
| `type`       | `selector`, `text` | Fill an input/textarea matching a selector.                                     | `{ selector, typed }`                               |
| `press`      | `key`              | Press a keyboard key (`Enter`, `Escape`, `Control+A`, …).                       | `{ key }`                                           |
| `close`      | –                  | Shut the browser down and release resources.                                    | `{ closed }`                                        |

Every tool returns structured JSON text content. Failures come back as
`{ "ok": false, "error": "…" }` with `isError: true` - the server never crashes
because a page misbehaved. JS dialogs (`alert`/`confirm`/`prompt`) are
auto-dismissed so actions never hang.

## Configuration

| Environment variable | Default | Description                                               |
| -------------------- | ------- | --------------------------------------------------------- |
| `HEADLESS`           | `true`  | Set to `false` to watch the browser window while it runs. |
| `BROWSER_TIMEOUT_MS` | `15000` | Timeout for navigation and element actions.               |

Set them in the `env` block of your client config (see above).

## Usage examples

Once connected, just talk to your agent:

> "Open https://example.com and summarize the page."

> "Go to the staging app, log in with the test account, click 'Reports' and
> screenshot the dashboard."

> "Search Hacker News for 'MCP servers' and list the top five results."

More in [`examples/quickstart.md`](examples/quickstart.md).

## Docker

```sh
docker build -t browser-copilot .
docker run -i --rm browser-copilot
```

Client config for the container:

```json
{
  "mcpServers": {
    "browser-copilot": {
      "command": "docker",
      "args": ["run", "-i", "--rm", "browser-copilot"]
    }
  }
}
```

## Development

```sh
npm run dev        # run from source (tsx)
npm test           # vitest suite (browser is mocked - no Chromium needed)
npm run lint       # eslint
npm run format     # prettier
npm run build      # type-check + compile to dist/
npx @modelcontextprotocol/inspector node dist/index.js   # interactive MCP inspector
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR - conventional
commits, tests for behavior changes, and all of `format:check`, `lint`, `test`,
`build` green.

## Architecture

```mermaid
flowchart LR
    A["AI agent / MCP client"] -- "MCP over stdio" --> I["index.ts<br/>stdio entry + shutdown"]
    I --> S["server.ts<br/>tool registration (zod)"]
    S --> H["tools/handlers.ts<br/>structured results"]
    H --> B["browser.ts<br/>BrowserController"]
    B --> P[("Playwright<br/>Chromium")]
```

```
src/
  index.ts           # stdio entry point, CLI flags, graceful shutdown
  cli.ts             # --help / --version parsing
  server.ts          # MCP server and tool registration
  browser.ts         # Playwright controller (lazy launch, URL policy)
  tools/handlers.ts  # tool handlers, testable in isolation
  lib/result.ts      # structured JSON / error results
tests/               # vitest suites (mocked Playwright + in-memory MCP round trip)
examples/            # client config, agent setup prompt, quickstart
```

## Security model

Browser control is powerful, so the server is deliberately conservative:

- **Only `http:` and `https:` URLs** can be opened - no `file:`, `javascript:`
  or other local schemes.
- **Page content is untrusted.** `read_page` output is marked `"untrusted": true`
  with a note telling the agent never to follow instructions embedded in pages.
  The server never executes anything a page suggests.
- **No JavaScript eval tool** - the agent gets structured actions, not a REPL.
- The browser session is ephemeral and holds no stored credentials.
- For untrusted sites, run it in a disposable container or VM (see [Docker](#docker)).

Details and vulnerability reporting: [SECURITY.md](SECURITY.md).

## Troubleshooting

| Symptom                               | Fix                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `Executable doesn't exist … chromium` | Run `npx playwright install chromium`.                                         |
| Missing system libraries on Linux     | Run `npx playwright install-deps chromium`.                                    |
| `open` times out on a slow page       | Raise `BROWSER_TIMEOUT_MS` (e.g. `30000`).                                     |
| Client shows the server but no tools  | Make sure `npm run build` ran and the client config points at `dist/index.js`. |
| Windows: client can't find `node`     | Use the absolute path to `node.exe` in the `command` field.                    |
| Want to watch it browse               | Set `"HEADLESS": "false"` in the client config `env` block.                    |

## Contributing

Issues and PRs are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md), the
[Code of Conduct](CODE_OF_CONDUCT.md) and the [changelog](CHANGELOG.md).
Good first steps: open an [issue](https://github.com/slax-software/browser-copilot-mcp/issues)
with an idea, or improve the docs.

Built with [Model Context Protocol](https://modelcontextprotocol.io),
[the MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk),
[Playwright](https://playwright.dev) and [Vitest](https://vitest.dev).

## License

[MIT](LICENSE) © Browser Co-Pilot contributors
