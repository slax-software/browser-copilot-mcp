# Clients & agents

Browser Co-Pilot speaks plain MCP over stdio, so any MCP client can spawn it.
The generic config block:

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

## Typical config locations

| Client           | Where                                                  |
| ---------------- | ------------------------------------------------------ |
| Claude Desktop   | `claude_desktop_config.json` in the app data folder    |
| Cursor           | `~/.cursor/mcp.json` or `.cursor/mcp.json` per project |
| VS Code          | `.vscode/mcp.json` in the workspace                    |
| OpenCode         | `opencode.json` → `mcp.servers`                        |
| Cline / Roo Code | the MCP section of the extension settings              |

The JSON shape may differ slightly per client (`mcpServers` vs `servers` vs
`mcp.servers`) - keep the `command` / `args` / `env` fields as shown.

## Let an agent set it up for you

Paste this into your coding agent:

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

## Docker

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

## Compatible with

Any MCP client with stdio support - Claude Desktop, Cursor, VS Code, OpenCode,
Cline, Roo Code, Zed, Windsurf, or your own SDK client. If your client supports
`mcpServers`-style JSON config, it works.
