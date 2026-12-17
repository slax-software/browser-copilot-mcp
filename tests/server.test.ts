import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowserController } from '../src/browser.js';
import { createServer } from '../src/server.js';
import { createFakeBrowser, createFakePage } from './helpers/fake-playwright.js';

const { launchMock } = vi.hoisted(() => ({ launchMock: vi.fn() }));
vi.mock('playwright', () => ({ chromium: { launch: launchMock } }));

async function connectClient(): Promise<Client> {
  const server = createServer(new BrowserController());
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

function textOf(result: CallToolResult): Record<string, unknown> {
  const block = result.content.find((c) => c.type === 'text');
  if (!block || block.type !== 'text') {
    return {};
  }
  return JSON.parse(block.text) as Record<string, unknown>;
}

describe('MCP server (in-memory round trip)', () => {
  beforeEach(() => {
    launchMock.mockReset();
    const { page } = createFakePage();
    const { browser } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
  });

  it('lists all seven browser tools', async () => {
    const client = await connectClient();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'click',
      'close',
      'open',
      'press',
      'read_page',
      'screenshot',
      'type',
    ]);
    await client.close();
  });

  it('calls open and read_page end to end', async () => {
    const client = await connectClient();
    const open = await client.callTool({ name: 'open', arguments: { url: 'https://example.com' } });
    expect(open.isError).toBeUndefined();
    const read = (await client.callTool({ name: 'read_page', arguments: {} })) as CallToolResult;
    expect(textOf(read)).toMatchObject({ ok: true, untrusted: true });
    await client.close();
  });

  it('returns tool errors for failing calls without crashing', async () => {
    const client = await connectClient();
    const result = await client.callTool({ name: 'click', arguments: { selector: '#missing' } });
    expect(result.isError).toBe(true);
    await client.close();
  });
});
