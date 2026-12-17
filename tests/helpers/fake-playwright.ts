import { vi } from 'vitest';
import type { Browser, Page } from 'playwright';

export interface FakeLocator {
  first: () => FakeLocator;
  click: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  evaluate: ReturnType<typeof vi.fn>;
  innerText: ReturnType<typeof vi.fn>;
}

export function createFakeLocator(): FakeLocator {
  const locator: FakeLocator = {
    first: () => locator,
    click: vi.fn().mockResolvedValue(undefined),
    fill: vi.fn().mockResolvedValue(undefined),
    evaluate: vi
      .fn()
      .mockImplementation((fn: (el: { tagName: string }) => unknown) =>
        Promise.resolve(fn({ tagName: 'BUTTON' })),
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
  evaluate: ReturnType<typeof vi.fn>;
  screenshot: ReturnType<typeof vi.fn>;
  locator: ReturnType<typeof vi.fn>;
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
    evaluate: vi.fn().mockResolvedValue({
      text: 'Hello from the page',
      links: [{ text: 'Example', href: 'https://example.com/' }],
    }),
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-png-bytes')),
    locator: vi.fn().mockReturnValue(locator),
    keyboard: { press: vi.fn().mockResolvedValue(undefined) },
    setDefaultTimeout: vi.fn(),
    on: vi.fn(),
  };
  return { page: mocks as unknown as Page, mocks, locator };
}

export interface FakeBrowserMocks {
  newPage: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  isConnected: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
}

export function createFakeBrowser(page: Page): {
  browser: Browser;
  mocks: FakeBrowserMocks;
} {
  const mocks: FakeBrowserMocks = {
    newPage: vi.fn().mockResolvedValue(page),
    close: vi.fn().mockResolvedValue(undefined),
    isConnected: vi.fn().mockReturnValue(true),
    on: vi.fn(),
  };
  return { browser: mocks as unknown as Browser, mocks };
}
