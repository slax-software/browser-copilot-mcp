import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  let pageMocks: ReturnType<typeof createFakePage>['mocks'];
  let locator: ReturnType<typeof createFakePage>['locator'];

  beforeEach(() => {
    launchMock.mockReset();
    const { page, mocks, locator: fakeLocator } = createFakePage();
    const { browser } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    handlers = createToolHandlers(new BrowserController());
    pageMocks = mocks;
    locator = fakeLocator;
  });

  afterEach(async () => {
    await rm(join(process.cwd(), '.test-tmp-handlers'), { recursive: true, force: true });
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

  it('snapshot is flagged as untrusted', async () => {
    pageMocks.evaluate.mockResolvedValue([{ ref: 'e1', role: 'button', name: 'Go' }]);
    await handlers.open({ url: 'https://example.com' });
    const payload = textOf(await handlers.snapshot());
    expect(payload).toMatchObject({ ok: true, untrusted: true });
    expect(payload.nodes).toEqual([{ ref: 'e1', role: 'button', name: 'Go' }]);
  });

  it('list_forms wraps fields', async () => {
    pageMocks.evaluate.mockResolvedValue([
      {
        selector: '#q',
        tag: 'input',
        type: 'text',
        label: 'Search',
        value: '',
        required: false,
        disabled: false,
      },
    ]);
    await handlers.open({ url: 'https://example.com' });
    const payload = textOf(await handlers.listForms());
    expect(payload.ok).toBe(true);
    expect(payload.fields).toHaveLength(1);
  });

  it('screenshot returns an image block plus metadata', async () => {
    await handlers.open({ url: 'https://example.com' });
    const result = await handlers.screenshot({ fullPage: true });
    const image = result.content.find((c) => c.type === 'image');
    expect(image).toMatchObject({ type: 'image', mimeType: 'image/png' });
    expect(textOf(result)).toMatchObject({ ok: true, tool: 'screenshot', fullPage: true });
  });

  it('click, type, hover, select_option and press pass arguments through', async () => {
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.click({ target: 'e1' }))).toMatchObject({
      ok: true,
      selector: 'e1',
      tag: 'button',
    });
    expect(textOf(await handlers.type({ target: '#q', text: 'mcp' }))).toMatchObject({
      ok: true,
      typed: 3,
    });
    expect(textOf(await handlers.hover({ target: '#menu' }))).toMatchObject({
      ok: true,
      selector: '#menu',
    });
    expect(
      textOf(await handlers.selectOption({ target: '#color', value: 'picked' })),
    ).toMatchObject({
      ok: true,
      selected: ['picked'],
    });
    expect(textOf(await handlers.press({ key: 'Enter' }))).toMatchObject({
      ok: true,
      key: 'Enter',
    });
    expect(locator.fill).toHaveBeenCalled();
  });

  it('wait_for requires a selector or text', async () => {
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.waitFor({ selector: '#ready' }))).toMatchObject({
      ok: true,
      matched: 'selector',
    });
    const bad = await handlers.waitFor({});
    expect(bad.isError).toBe(true);
  });

  it('navigation helpers return page metadata', async () => {
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.goBack())).toMatchObject({ ok: true, tool: 'go_back' });
    expect(textOf(await handlers.reload())).toMatchObject({ ok: true, tool: 'reload' });
  });

  it('extract_table returns headers and rows', async () => {
    locator.evaluate.mockResolvedValue([
      ['Name', 'Stars'],
      ['browser-copilot-mcp', '100'],
    ]);
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.extractTable({ selector: '#repos' }))).toMatchObject({
      ok: true,
      headers: ['Name', 'Stars'],
      rowCount: 1,
    });
  });

  it('console_logs reads and clears the buffer', async () => {
    await handlers.open({ url: 'https://example.com' });
    const handler = pageMocks.on.mock.calls.find(([evt]) => evt === 'console')?.[1] as (
      msg: unknown,
    ) => void;
    handler({ type: () => 'log', text: () => 'hello' });
    expect(textOf(await handlers.consoleLogs())).toMatchObject({ ok: true, total: 1 });
    await handlers.consoleLogs({ clear: true });
    expect(textOf(await handlers.consoleLogs())).toMatchObject({ total: 0 });
  });

  it('save_state, load_state and save_page work inside the workspace', async () => {
    await handlers.open({ url: 'https://example.com' });
    expect(
      textOf(await handlers.saveState({ path: '.test-tmp-handlers/state.json' })),
    ).toMatchObject({
      ok: true,
      saved: true,
    });
    expect(
      textOf(await handlers.savePage({ path: '.test-tmp-handlers/page.html', format: 'html' })),
    ).toMatchObject({
      ok: true,
      format: 'html',
    });
    // the fake storageState does not write to disk - create the file it would have written
    await mkdir(join(process.cwd(), '.test-tmp-handlers'), { recursive: true });
    await writeFile(join(process.cwd(), '.test-tmp-handlers', 'state.json'), '{"cookies":[]}');
    expect(
      textOf(await handlers.loadState({ path: '.test-tmp-handlers/state.json' })),
    ).toMatchObject({
      ok: true,
      loaded: true,
    });
  });

  it('set_viewport validates and resizes', async () => {
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.setViewport({ width: 390, height: 844 }))).toMatchObject({
      ok: true,
      width: 390,
    });
    expect((await handlers.setViewport({ width: 5, height: 5 })).isError).toBe(true);
  });

  it('close reports whether a browser was open', async () => {
    expect(textOf(await handlers.close())).toMatchObject({ ok: true, closed: false });
    await handlers.open({ url: 'https://example.com' });
    expect(textOf(await handlers.close())).toMatchObject({ ok: true, closed: true });
  });
});
