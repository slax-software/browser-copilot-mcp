import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowserController } from '../src/browser.js';
import { createToolHandlers, type ToolHandlers } from '../src/tools/handlers.js';
import { createFakeBrowser, createFakePage } from './helpers/fake-playwright.js';

const { launchMock } = vi.hoisted(() => ({ launchMock: vi.fn() }));
vi.mock('playwright', () => ({ chromium: { launch: launchMock } }));

function textOf(result: CallToolResult): Record<string, unknown> {
  const block = result.content.find((c) => c.type === 'text');
  if (!block || block.type !== 'text') {
    return {};
  }
  return JSON.parse(block.text) as Record<string, unknown>;
}

describe('tool handlers', () => {
  let handlers: ToolHandlers;

  beforeEach(() => {
    launchMock.mockReset();
    const { page } = createFakePage();
    const { browser } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    handlers = createToolHandlers(new BrowserController());
  });

  it('open returns structured success JSON', async () => {
    const result = await handlers.open({ url: 'https://example.com' });
    expect(result.isError).toBeUndefined();
    expect(textOf(result)).toMatchObject({
      ok: true,
      tool: 'open',
      status: 200,
      title: 'Example Domain',
    });
  });

  it('open reports invalid urls as tool errors instead of throwing', async () => {
    const result = await handlers.open({ url: 'ftp://example.com' });
    expect(result.isError).toBe(true);
    const payload = textOf(result);
    expect(payload.ok).toBe(false);
    expect(payload.tool).toBe('open');
    expect(String(payload.error)).toMatch(/Unsupported URL protocol/);
  });

  it('read_page flags content as untrusted', async () => {
    await handlers.open({ url: 'https://example.com' });
    const payload = textOf(await handlers.readPage());
    expect(payload).toMatchObject({ ok: true, untrusted: true, text: 'Hello from the page' });
    expect(String(payload.note)).toMatch(/untrusted/i);
  });

  it('read_page without a page returns a helpful error', async () => {
    const result = await handlers.readPage();
    expect(result.isError).toBe(true);
    expect(String(textOf(result).error)).toMatch(/open/);
  });

  it('screenshot returns an image block plus metadata', async () => {
    await handlers.open({ url: 'https://example.com' });
    const result = await handlers.screenshot();
    const image = result.content.find((c) => c.type === 'image');
    expect(image).toMatchObject({ type: 'image', mimeType: 'image/png' });
    expect(textOf(result)).toMatchObject({ ok: true, tool: 'screenshot' });
  });

  it('click, type and press pass arguments through', async () => {
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.click({ selector: '#go' }))).toMatchObject({
      ok: true,
      selector: '#go',
      tag: 'button',
    });
    expect(textOf(await handlers.type({ selector: '#q', text: 'mcp' }))).toMatchObject({
      ok: true,
      typed: 3,
    });
    expect(textOf(await handlers.press({ key: 'Enter' }))).toMatchObject({
      ok: true,
      key: 'Enter',
    });
  });

  it('close reports whether a browser was open', async () => {
    expect(textOf(await handlers.close())).toMatchObject({ ok: true, closed: false });
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.close())).toMatchObject({ ok: true, closed: true });
  });
});
