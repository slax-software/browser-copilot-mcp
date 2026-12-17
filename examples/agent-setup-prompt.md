# Set up Browser Co-Pilot MCP with an AI agent

Copy this prompt into your coding agent (Claude Code, Cursor, OpenCode, ...).
Fill in the path where you want the repo.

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

## Notes for the agent

- The server speaks MCP over **stdio**; nothing listens on a port.
- `npm test` works without Chromium, but real browser use needs
  `npx playwright install chromium`.
- Set `"HEADLESS": "false"` in the client config to watch the browser.
- If you are contributing code to the repo itself, read `AGENTS.md` first.
