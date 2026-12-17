import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowserController, BrowserNotOpenError } from '../src/browser.js';
import { createFakeBrowser, createFakePage } from './helpers/fake-playwright.js';

const { launchMock } = vi.hoisted(() => ({ launchMock: vi.fn() }));
vi.mock('playwright', () => ({ chromium: { launch: launchMock } }));

describe('BrowserController', () => {
  beforeEach(() => {
    launchMock.mockReset();
  });

  function setup() {
    const { page, mocks, locator } = createFakePage();
    const { browser, mocks: browserMocks } = createFakeBrowser(page);
    launchMock.mockResolvedValue(browser);
    return { controller: new BrowserController(), page: mocks, browser: browserMocks, locator };
  }

  it('does not launch the browser until the first open', async () => {
    const { controller } = setup();
    expect(launchMock).not.toHaveBeenCalled();
    await controller.open('https://example.com');
    expect(launchMock).toHaveBeenCalledTimes(1);
    expect(launchMock).toHaveBeenCalledWith({ headless: true });
  });

  it('reuses the same page across calls', async () => {
    const { controller, browser } = setup();
    await controller.open('https://example.com');
    await controller.open('https://example.org');
    expect(launchMock).toHaveBeenCalledTimes(1);
    expect(browser.newPage).toHaveBeenCalledTimes(1);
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

  it('requires an open page for page tools', async () => {
    const { controller } = setup();
    await expect(controller.readPage()).rejects.toBeInstanceOf(BrowserNotOpenError);
    await expect(controller.screenshot()).rejects.toThrow(/open/);
    await expect(controller.click('#x')).rejects.toThrow(BrowserNotOpenError);
    await expect(controller.type('#x', 'hi')).rejects.toThrow(BrowserNotOpenError);
    await expect(controller.press('Enter')).rejects.toThrow(BrowserNotOpenError);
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

  it('clicks, types and presses keys', async () => {
    const { controller, locator, page } = setup();
    await controller.open('https://example.com');
    await expect(controller.click('#submit')).resolves.toEqual({
      selector: '#submit',
      tag: 'button',
      text: 'Submit',
    });
    expect(locator.click).toHaveBeenCalledTimes(1);
    await expect(controller.type('#name', 'Jaden')).resolves.toEqual({
      selector: '#name',
      typed: 5,
    });
    expect(locator.fill).toHaveBeenCalledWith('Jaden', { timeout: 15_000 });
    await expect(controller.press('Enter')).resolves.toEqual({ key: 'Enter' });
    expect(page.keyboard.press).toHaveBeenCalledWith('Enter');
  });

  it('captures screenshots as base64 png', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    const shot = await controller.screenshot();
    expect(shot.mimeType).toBe('image/png');
    expect(shot.data).toBe(Buffer.from('fake-png-bytes').toString('base64'));
    expect(page.screenshot).toHaveBeenCalledWith({ type: 'png', fullPage: false });
    await controller.screenshot({ fullPage: true });
    expect(page.screenshot).toHaveBeenLastCalledWith({ type: 'png', fullPage: true });
  });

  it('auto-dismisses JS dialogs so actions never hang', async () => {
    const { controller, page } = setup();
    await controller.open('https://example.com');
    expect(page.on).toHaveBeenCalledWith('dialog', expect.any(Function));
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
});
