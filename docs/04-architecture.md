# Architecture

```mermaid
flowchart LR
    A["AI agent / MCP client"] -- "MCP over stdio" --> I["index.ts<br/>stdio entry + shutdown"]
    I --> S["server.ts<br/>tool registration (zod)"]
    S --> H["tools/handlers.ts<br/>structured results"]
    H --> B["browser.ts<br/>BrowserController"]
    B --> P[("Playwright<br/>Chromium")]
```

## Modules

| File                    | Responsibility                                                      |
| ----------------------- | ------------------------------------------------------------------- |
| `src/index.ts`          | Entry point: CLI flags, stdio transport, SIGINT/SIGTERM shutdown    |
| `src/cli.ts`            | `--help` / `--version` parsing                                      |
| `src/server.ts`         | `McpServer` creation and tool registration with zod schemas         |
| `src/browser.ts`        | `BrowserController`: lazy Chromium launch, URL policy, page actions |
| `src/tools/handlers.ts` | Tool handlers returning `CallToolResult`s (testable in isolation)   |
| `src/lib/result.ts`     | JSON success/error result builders                                  |

## Request lifecycle

1. The MCP client calls a tool, e.g. `click` with `{ target }`.
2. The SDK validates the arguments against the zod schema in `server.ts`.
3. `handlers.ts` invokes the matching `BrowserController` method.
4. The controller launches Chromium on first use (`chromium.launch`), creates
   one context and page, and enforces the http/https + private-network policy.
5. Targets resolve either as `data-bcp-ref` refs (from `snapshot`) or CSS selectors.
6. The handler wraps the outcome as JSON text content, or as an error result
   (`isError: true`) instead of an exception.

## Design decisions

- **Lazy launch** - no browser process until the first tool call; nothing
  runs when the server is idle.
- **One page, one browser** - simple and predictable; `close` resets both.
- **Untrusted page content** - `read_page` returns data clearly marked
  `untrusted`, and no tool ever executes page-suggested actions.
- **No JS eval tool** - keeps the attack surface to seven well-defined actions.
- **stdout is protocol** - all logging goes to stderr.

## Testing

Vitest with a mocked Playwright layer (`tests/helpers/fake-playwright.ts`)
covers the controller and handlers, plus an in-memory MCP client/server round
trip through the real SDK (`InMemoryTransport`). CI runs format check, lint,
tests and build on Node 20 and 22.
