import { vi } from 'vitest';
import type { Browser, BrowserContext, Page } from 'playwright';

export interface FakeLocator {
  first: () => FakeLocator;
  click: ReturnType<typeof vi.fn>;
  hover: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  pressSequentially: ReturnType<typeof vi.fn>;
  selectOption: ReturnType<typeof vi.fn>;
  screenshot: ReturnType<typeof vi.fn>;
  waitFor: ReturnType<typeof vi.fn>;
  evaluate: ReturnType<typeof vi.fn>;
  innerText: ReturnType<typeof vi.fn>;
}

export function createFakeLocator(): FakeLocator {
  const locator: FakeLocator = {
    first: () => locator,
    click: vi.fn().mockResolvedValue(undefined),
    hover: vi.fn().mockResolvedValue(undefined),
    fill: vi.fn().mockResolvedValue(undefined),
    pressSequentially: vi.fn().mockResolvedValue(undefined),
    selectOption: vi.fn().mockResolvedValue(['picked']),
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-element-png')),
    waitFor: vi.fn().mockResolvedValue(undefined),
    evaluate: vi
      .fn()
      .mockImplementation((fn: (el: unknown) => unknown) =>
        Promise.resolve(
          fn({ tagName: 'BUTTON', querySelectorAll: () => [], querySelector: () => null }),
        ),
      ),
    innerText: vi.fn().mockResolvedValue('Submit'),
  };
  return locator;
}

export interface FakePageMocks {
  isClosed: ReturnType<typeof vi.fn>;
  url: ReturnType<typeof vi.fn>;
  title: ReturnType<typeof vi.fn>;
  goto: ReturnType<typeof vi.fn>;
  goBack: ReturnType<typeof vi.fn>;
  reload: ReturnType<typeof vi.fn>;
  content: ReturnType<typeof vi.fn>;
  evaluate: ReturnType<typeof vi.fn>;
  screenshot: ReturnType<typeof vi.fn>;
  setViewportSize: ReturnType<typeof vi.fn>;
  waitForLoadState: ReturnType<typeof vi.fn>;
  locator: ReturnType<typeof vi.fn>;
  getByText: ReturnType<typeof vi.fn>;
  keyboard: { press: ReturnType<typeof vi.fn> };
  setDefaultTimeout: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
}

export function createFakePage(): {
  page: Page;
  mocks: FakePageMocks;
  locator: FakeLocator;
} {
  const locator = createFakeLocator();
  const mocks: FakePageMocks = {
    isClosed: vi.fn().mockReturnValue(false),
    url: vi.fn().mockReturnValue('https://example.com/'),
    title: vi.fn().mockResolvedValue('Example Domain'),
    goto: vi.fn().mockResolvedValue({ status: () => 200 }),
    goBack: vi.fn().mockResolvedValue({ status: () => 200 }),
    reload: vi.fn().mockResolvedValue({ status: () => 200 }),
    content: vi.fn().mockResolvedValue('<html><body>Example</body></html>'),
    evaluate: vi.fn().mockResolvedValue({
      text: 'Hello from the page',
      links: [{ text: 'Example', href: 'https://example.com/' }],
    }),
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-png-bytes')),
    setViewportSize: vi.fn().mockResolvedValue(undefined),
    waitForLoadState: vi.fn().mockResolvedValue(undefined),
    locator: vi.fn().mockReturnValue(locator),
    getByText: vi.fn().mockReturnValue(locator),
    keyboard: { press: vi.fn().mockResolvedValue(undefined) },
    setDefaultTimeout: vi.fn(),
    on: vi.fn(),
  };
  return { page: mocks as unknown as Page, mocks, locator };
}

export interface FakeContextMocks {
  newPage: ReturnType<typeof vi.fn>;
  storageState: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}

export interface FakeBrowserMocks {
  newContext: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  isConnected: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
}

export function createFakeBrowser(page: Page): {
  browser: Browser;
  mocks: FakeBrowserMocks;
  contextMocks: FakeContextMocks;
} {
  const contextMocks: FakeContextMocks = {
    newPage: vi.fn().mockResolvedValue(page),
    storageState: vi.fn().mockResolvedValue({ cookies: [], origins: [] }),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const mocks: FakeBrowserMocks = {
    newContext: vi.fn().mockResolvedValue(contextMocks as unknown as BrowserContext),
    close: vi.fn().mockResolvedValue(undefined),
    isConnected: vi.fn().mockReturnValue(true),
    on: vi.fn(),
  };
  return { browser: mocks as unknown as Browser, mocks, contextMocks };
}
