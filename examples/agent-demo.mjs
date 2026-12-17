#!/usr/bin/env node
// End-to-end demo: spawns the built server over stdio and drives it with the
// official MCP SDK client - a miniature "agent" you can read top to bottom.
//
// Usage (from the repo root, after `npm run build` and
// `npx playwright install chromium`):
//   node examples/agent-demo.mjs
//   HEADLESS=false node examples/agent-demo.mjs   # watch the browser

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['dist/index.js'],
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  env: { ...process.env, HEADLESS: process.env.HEADLESS ?? 'true' },
  stderr: 'inherit',
});

const client = new Client({ name: 'agent-demo', version: '0.1.0' });
await client.connect(transport);

const { tools } = await client.listTools();
console.log(`Connected - ${tools.length} tools: ${tools.map((t) => t.name).join(', ')}\n`);

async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  for (const block of result.content) {
    if (block.type === 'text') {
      console.log(`${name} →\n${block.text}\n`);
    } else {
      console.log(`${name} → <${block.type} block: ${block.mimeType ?? 'unknown'}>\n`);
    }
  }
  if (result.isError) {
    throw new Error(`tool "${name}" failed`);
  }
  return result;
}

try {
  await call('open', { url: 'https://example.com' });
  await call('read_page');
  await call('screenshot');
  await call('click', { selector: 'a' });
  await call('read_page');
} finally {
  await call('close');
  await client.close();
}
