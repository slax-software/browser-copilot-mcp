#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { BrowserController } from './browser.js';
import { parseCliArgs, USAGE } from './cli.js';
import { createServer, SERVER_VERSION } from './server.js';

// NOTE: stdout is reserved for the MCP protocol. All logging goes to stderr.
const action = parseCliArgs(process.argv.slice(2));
if (action === 'help') {
  console.log(USAGE);
  process.exit(0);
}
if (action === 'version') {
  console.log(`browser-copilot-mcp ${SERVER_VERSION}`);
  process.exit(0);
}

const controller = BrowserController.fromEnv();
const server = createServer(controller);

let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.error(`[browser-copilot] received ${signal}, shutting down…`);
  try {
    await controller.close();
  } catch (error) {
    console.error('[browser-copilot] error while closing browser:', error);
  }
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[browser-copilot] MCP server ready on stdio (headless=${controller.headlessMode})`);
