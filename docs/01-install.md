# Install & build

## Requirements

- **Node.js 20+** (`node --version`) - see [.nvmrc](../.nvmrc)
- `npm` (ships with Node)
- Chromium is downloaded by Playwright in one command below

## From source

```sh
git clone https://github.com/slax-software/browser-copilot-mcp.git
cd browser-copilot-mcp
npm install
npx playwright install chromium
npm run build
```

Then point your MCP client at `dist/index.js` - see [03-clients](03-clients.md).

## Environment variables

| Variable                | Default | Description                                       |
| ----------------------- | ------- | ------------------------------------------------- |
| `HEADLESS`              | `true`  | `false` shows the browser window while it runs.   |
| `BROWSER_TIMEOUT_MS`    | `15000` | Timeout for navigation and element actions.       |
| `ALLOW_PRIVATE_NETWORK` | `false` | `true` permits localhost/LAN URLs.                |
| `BROWSER_CHANNEL`       | –       | `chrome` or `msedge` to use an installed browser. |

Set them in your client config's `env` block, or when running manually:

```sh
HEADLESS=false npm start     # watch it browse
```

## Docker

```sh
docker build -t browser-copilot .
docker run -i --rm browser-copilot
```

The image is based on `node:20-slim` with Chromium and its system
dependencies preinstalled. Client config:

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

## Run it manually

```sh
npm start        # from dist/
npm run dev      # from source, with tsx
```

The server speaks MCP over **stdio** - it is meant to be launched by an MCP
client, not used from a terminal directly. `--help` and `--version` work
standalone:

```sh
node dist/index.js --help
```

## Troubleshooting

| Symptom                               | Fix                                           |
| ------------------------------------- | --------------------------------------------- |
| `Executable doesn't exist … chromium` | `npx playwright install chromium`             |
| Missing system libraries on Linux     | `npx playwright install-deps chromium`        |
| `open` times out on a slow page       | raise `BROWSER_TIMEOUT_MS`                    |
| Client shows no tools                 | rebuild and check the path to `dist/index.js` |
