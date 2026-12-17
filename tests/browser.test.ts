import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowserController, BrowserNotOpenError } from '../src/browser.js';
import { createFakeBrowser, createFakePage } from './helpers/fake-playwright.js';

const { launchMock } = vi.hoisted(() => ({ launchMock: vi.fn() }));
vi.mock('playwright', () => ({ chromium: { launch: launchMock } }));

describe('BrowserController', () => {
  beforeEach(() => {
    launchMock.mockReset();
  });

  afterEach(async () => {
    await rm(join(process.cwd(), '.test-tmp-browser'), { recursive: true, force: true });
  });

  function setup(options: { allowPrivateNetwork?: boolean } = {}) {
    const { page, mocks, locator } = createFakePage();
    const { browser, mocks: browserMocks, contextMocks } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    return {
      controller: new BrowserController(options),
      page: mocks,
      browser: browserMocks,
      context: contextMocks,
      locator,
    };
  }

  it('does not launch the browser until the first open', async () => {
    const { controller } = setup();
    expect(launchMock).not.toHaveBeenCalled();
    await controller.open('https://example.com');
    expect(launchMock).toHaveBeenCalledTimes(1);
    expect(launchMock).toHaveBeenCalledWith({ headless: true });
  });

  it('reuses the same page across calls', async () => {
    const { controller, context } = setup();
    await controller.open('https://example.com');
    await controller.open('https://example.org');
    expect(launchMock).toHaveBeenCalledTimes(1);
    expect(context.newPage).toHaveBeenCalledTimes(1);
  });

  it('returns navigation metadata', async () => {
    const { controller } = setup();
    await expect(controller.open('https://example.com')).resolves.toEqual({
      url: 'https://example.com/',
      title: 'Example Domain',
      status: 200,
    });
  });

  it('rejects invalid urls', async () => {
    const { controller } = setup();
    await expect(controller.open('not a url')).rejects.toThrow(/Invalid URL/);
  });

  it('rejects non-http(s) protocols', async () => {
    const { controller } = setup();
    await expect(controller.open('file:///etc/passwd')).rejects.toThrow(/Unsupported URL protocol/);
    await expect(controller.open('javascript:alert(1)')).rejects.toThrow(
      /Unsupported URL protocol/,
    );
  });

  it('blocks private-network urls by default', async () => {
    const { controller } = setup();
    await expect(controller.open('http://localhost:3000')).rejects.toThrow(/private-network/);
    await expect(controller.open('http://192.168.1.10/admin')).rejects.toThrow(/private-network/);
  });

  it('allows private-network urls when opted in', async () => {
    const { controller } = setup({ allowPrivateNetwork: true });
    await expect(controller.open('http://localhost:3000')).resolves.toMatchObject({
      status: 200,
    });
  });

  it('requires an open page for page tools', async () => {
    const { controller } = setup();
    await expect(controller.readPage()).rejects.toBeInstanceOf(BrowserNotOpenError);
    await expect(controller.screenshot()).rejects.toThrow(/open/);
    await expect(controller.click('#x')).rejects.toThrow(BrowserNotOpenError);
    await expect(controller.type('#x', 'hi')).rejects.toThrow(BrowserNotOpenError);
    await expect(controller.press('Enter')).rejects.toThrow(BrowserNotOpenError);
    await expect(controller.saveState('.state/x.json')).rejects.toBeInstanceOf(BrowserNotOpenError);
  });

  it('truncates very long page text', async () => {
    const { controller, page } = setup();
    page.evaluate.mockResolvedValue({ text: 'x'.repeat(25_000), links: [] });
    await controller.open('https://example.com');
    const result = await controller.readPage();
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBeLessThan(25_000);
    expect(result.text.endsWith('[truncated]')).toBe(true);
  });

  it('returns page text together with links', async () => {
    const { controller } = setup();
    await controller.open('https://example.com');
    const result = await controller.readPage();
    expect(result.text).toBe('Hello from the page');
    expect(result.links).toEqual([{ text: 'Example', href: 'https://example.com/' }]);
  });

  it('snapshot returns nodes and a hint', async () => {
    const { controller, page } = setup();
    page.evaluate.mockResolvedValue([{ ref: 'e1', role: 'link', name: 'More' }]);
    await controller.open('https://example.com');
    const result = await controller.snapshot();
    expect(result.nodes).toEqual([{ ref: 'e1', role: 'link', name: 'More' }]);
    expect(result.hint).toMatch(/e12|ref/i);
  });

  it('list_forms returns fields', async () => {
    const { controller, page } = setup();
    page.evaluate.mockResolvedValue([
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
    await controller.open('https://example.com');
    const result = await controller.listForms();
    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]).toMatchObject({ selector: '#q', label: 'Search' });
  });

  it('clicks by ref or selector', async () => {
    const { controller, page, locator } = setup();
    await controller.open('https://example.com');
    await expect(controller.click('e12')).resolves.toMatchObject({
      selector: 'e12',
      tag: 'button',
      text: 'Submit',
      url: 'https://example.com/',
    });
    expect(page.locator).toHaveBeenCalledWith('[data-bcp-ref="e12"]');
    await controller.click('#submit');
    expect(page.locator).toHaveBeenLastCalledWith('#submit');
    expect(locator.click).toHaveBeenCalledTimes(2);
  });

  it('types instantly by default and slowly on request', async () => {
    const { controller, locator } = setup();
    await controller.open('https://example.com');
    await expect(controller.type('#name', 'Jaden')).resolves.toMatchObject({ typed: 5 });
    expect(locator.fill).toHaveBeenCalledWith('Jaden', { timeout: 15_000 });
    await controller.type('#name', 'abc', true);
    expect(locator.pressSequentially).toHaveBeenCalledWith('abc', { timeout: 15_000 });
  });

  it('selects options and reports the chosen values', async () => {
    const { controller, locator } = setup();
    await controller.open('https://example.com');
    const result = await controller.selectOption('#color', 'picked');
    expect(locator.selectOption).toHaveBeenCalledWith('picked', { timeout: 15_000 });
    expect(result.selected).toEqual(['picked']);
  });

  it('hovers elements', async () => {
    const { controller, locator } = setup();
    await controller.open('https://example.com');
    await expect(controller.hover('#menu')).resolves.toMatchObject({ selector: '#menu' });
    expect(locator.hover).toHaveBeenCalledTimes(1);
  });

  it('presses keys', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    await expect(controller.press('Enter')).resolves.toEqual({ key: 'Enter' });
    expect(page.keyboard.press).toHaveBeenCalledWith('Enter');
  });

  it('waits for selectors or text', async () => {
    const { controller, page, locator } = setup();
    await controller.open('https://example.com');
    await expect(controller.waitFor({ selector: '#ready' })).resolves.toEqual({
      matched: 'selector',
      target: '#ready',
    });
    await expect(controller.waitFor({ text: 'Done' })).resolves.toEqual({
      matched: 'text',
      target: 'Done',
    });
    expect(page.getByText).toHaveBeenCalledWith('Done');
    expect(locator.waitFor).toHaveBeenCalledTimes(2);
    await expect(controller.waitFor({})).rejects.toThrow(/selector|text/);
  });

  it('navigates back and reloads', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    await expect(controller.goBack()).resolves.toMatchObject({ status: 200 });
    await expect(controller.reload()).resolves.toMatchObject({ status: 200 });
    expect(page.goBack).toHaveBeenCalledTimes(1);
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it('extracts tables into headers and rows', async () => {
    const { controller, locator } = setup();
    locator.evaluate.mockResolvedValue([
      ['Name', 'Stars'],
      ['browser-copilot-mcp', '100'],
      ['mcp-sentry', '42'],
    ]);
    await controller.open('https://example.com');
    const result = await controller.extractTable('#repos');
    expect(result.headers).toEqual(['Name', 'Stars']);
    expect(result.rowCount).toBe(2);
    expect(result.rows[0]).toEqual(['browser-copilot-mcp', '100']);
  });

  it('captures console messages, errors and dialogs', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    const handler = (event: string) =>
      page.on.mock.calls.find(([evt]) => evt === event)?.[1] as (arg: unknown) => void;
    handler('console')({ type: () => 'error', text: () => 'boom' });
    handler('pageerror')(new Error('bad code'));
    const dismiss = vi.fn().mockResolvedValue(undefined);
    handler('dialog')({ type: () => 'alert', message: () => 'hello', dismiss });
    expect(dismiss).toHaveBeenCalled();
    const { entries } = controller.consoleLogs();
    expect(entries.map((e) => e.kind)).toEqual(['console', 'pageerror', 'dialog']);
    expect(entries[0]).toMatchObject({ level: 'error', text: 'boom' });
    expect(controller.consoleLogs({ clear: true }).entries).toHaveLength(3);
    expect(controller.consoleLogs().entries).toHaveLength(0);
  });

  it('adopts popups as the new working page', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    const popupHandler = page.on.mock.calls.find(([evt]) => evt === 'popup')?.[1] as (
      popup: unknown,
    ) => void;
    const { mocks: popupMocks } = createFakePage();
    popupMocks.url.mockReturnValue('https://popup.example/');
    popupHandler(popupMocks);
    await expect(controller.pageMeta()).resolves.toEqual({
      url: 'https://popup.example/',
      title: 'Example Domain',
    });
  });

  it('captures screenshots of the page or an element', async () => {
    const { controller, page, locator } = setup();
    await controller.open('https://example.com');
    const shot = await controller.screenshot();
    expect(shot.mimeType).toBe('image/png');
    expect(page.screenshot).toHaveBeenCalledWith({ type: 'png', fullPage: false });
    await controller.screenshot({ fullPage: true });
    expect(page.screenshot).toHaveBeenLastCalledWith({ type: 'png', fullPage: true });
    await controller.screenshot({ selector: '#hero' });
    expect(locator.screenshot).toHaveBeenCalledWith({ type: 'png' });
  });

  it('saves state and page artifacts inside the workspace', async () => {
    const { controller, context } = setup();
    await controller.open('https://example.com');
    const state = await controller.saveState('.test-tmp-browser/state.json');
    expect(state.saved).toBe(true);
    expect(context.storageState).toHaveBeenCalledWith({
      path: join(process.cwd(), '.test-tmp-browser', 'state.json'),
    });
    const saved = await controller.savePage('.test-tmp-browser/page.md');
    expect(saved).toMatchObject({ saved: true, format: 'markdown' });
    await expect(controller.savePage('../outside.md')).rejects.toThrow(/outside the workspace/);
    await expect(controller.saveState('C:/Windows/evil.json')).rejects.toThrow(
      /outside the workspace/,
    );
  });

  it('loads state and applies it to the next context', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    await controller.savePage('.test-tmp-browser/state.json');
    await expect(controller.loadState('.test-tmp-browser/state.json')).resolves.toMatchObject({
      loaded: true,
    });
    expect(controller.isOpen).toBe(false);
    const { browser, mocks: browserMocks } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    await controller.open('https://example.com');
    expect(browserMocks.newContext).toHaveBeenCalledWith({
      storageState: join(process.cwd(), '.test-tmp-browser', 'state.json'),
    });
  });

  it('resizes the viewport with validation', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    await expect(controller.setViewport(390, 844)).resolves.toEqual({ width: 390, height: 844 });
    expect(page.setViewportSize).toHaveBeenCalledWith({ width: 390, height: 844 });
    await expect(controller.setViewport(10, 10)).rejects.toThrow(/100 and 5000/);
  });

  it('closes and relaunches on demand', async () => {
    const { controller } = setup();
    await controller.open('https://example.com');
    await expect(controller.close()).resolves.toEqual({ closed: true });
    expect(controller.isOpen).toBe(false);
    await expect(controller.close()).resolves.toEqual({ closed: false });
    await controller.open('https://example.com');
    expect(launchMock).toHaveBeenCalledTimes(2);
  });

  it('recovers when the browser disconnects', async () => {
    const { controller, browser } = setup();
    await controller.open('https://example.com');
    const disconnect = browser.on.mock.calls.find(([event]) => event === 'disconnected')?.[1] as
      (() => void) | undefined;
    expect(disconnect).toBeTypeOf('function');
    disconnect?.();
    expect(controller.isOpen).toBe(false);
    await controller.open('https://example.com');
    expect(launchMock).toHaveBeenCalledTimes(2);
  });

  it('honours HEADLESS=false from the environment', async () => {
    const { page } = createFakePage();
    const { browser } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    const controller = BrowserController.fromEnv({ HEADLESS: 'false' } as NodeJS.ProcessEnv);
    await controller.open('https://example.com');
    expect(launchMock).toHaveBeenCalledWith({ headless: false });
  });

  it('parses BROWSER_TIMEOUT_MS from the environment', async () => {
    const { page, mocks } = createFakePage();
    const { browser } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    const controller = BrowserController.fromEnv({
      BROWSER_TIMEOUT_MS: '2500',
    } as NodeJS.ProcessEnv);
    await controller.open('https://example.com');
    expect(mocks.setDefaultTimeout).toHaveBeenCalledWith(2500);
  });

  it('passes BROWSER_CHANNEL to the launcher', async () => {
    const { page } = createFakePage();
    const { browser } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    const controller = BrowserController.fromEnv({
      BROWSER_CHANNEL: 'chrome',
    } as NodeJS.ProcessEnv);
    await controller.open('https://example.com');
    expect(launchMock).toHaveBeenCalledWith({ headless: true, channel: 'chrome' });
  });

  it('allows private networks via ALLOW_PRIVATE_NETWORK', async () => {
    const { page } = createFakePage();
    const { browser } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    const controller = BrowserController.fromEnv({
      ALLOW_PRIVATE_NETWORK: 'true',
    } as NodeJS.ProcessEnv);
    await expect(controller.open('http://127.0.0.1:8080')).resolves.toMatchObject({ status: 200 });
  });
});
