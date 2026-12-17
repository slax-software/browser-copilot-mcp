import { chromium, type Browser, type Page } from 'playwright';

export interface BrowserControllerOptions {
  /** Run Chromium without a visible window. Defaults to true. */
  headless?: boolean;
  /** Timeout for navigation and element actions, in milliseconds. */
  defaultTimeoutMs?: number;
}

export interface PageInfo {
  url: string;
  title: string;
}

export interface NavigationResult extends PageInfo {
  status: number | null;
}

export interface ReadPageResult extends PageInfo {
  text: string;
  truncated: boolean;
  links: PageLink[];
}

export interface PageLink {
  text: string;
  href: string;
}

export interface ScreenshotResult {
  data: string;
  mimeType: 'image/png';
  bytes: number;
}

export interface ClickResult {
  selector: string;
  tag: string;
  text: string;
}

export interface TypeResult {
  selector: string;
  typed: number;
}

export interface CloseResult {
  closed: boolean;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_PAGE_TEXT_LENGTH = 20_000;

export class BrowserNotOpenError extends Error {
  constructor() {
    super('No browser page is open. Call the "open" tool with a URL first.');
    this.name = 'BrowserNotOpenError';
  }
}

/**
 * Owns a single Playwright Chromium instance and page.
 *
 * The browser is launched lazily on first use and reused across tool calls.
 * Only `http:` and `https:` URLs are allowed, so the agent cannot navigate to
 * `file:`, `javascript:` or other dangerous schemes.
 */
export class BrowserController {
  private browser: Browser | null = null;
  private page: Page | null = null;
  private readonly headless: boolean;
  private readonly defaultTimeoutMs: number;

  constructor(options: BrowserControllerOptions = {}) {
    this.headless = options.headless ?? true;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  /**
   * Build a controller from environment variables:
   * - `HEADLESS=false` shows the browser window (default: headless)
   * - `BROWSER_TIMEOUT_MS` overrides the action timeout
   */
  static fromEnv(env: NodeJS.ProcessEnv = process.env): BrowserController {
    const headless = env.HEADLESS?.trim().toLowerCase() !== 'false';
    const timeout = Number(env.BROWSER_TIMEOUT_MS);
    return new BrowserController({
      headless,
      defaultTimeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : undefined,
    });
  }

  get isOpen(): boolean {
    return this.page !== null && !this.page.isClosed();
  }

  get headlessMode(): boolean {
    return this.headless;
  }

  async open(url: string): Promise<NavigationResult> {
    const parsed = parseUrl(url);
    const page = await this.ensurePage();
    const response = await page.goto(parsed.toString(), {
      waitUntil: 'domcontentloaded',
      timeout: this.defaultTimeoutMs,
    });
    return { ...(await this.pageInfo(page)), status: response?.status() ?? null };
  }

  async readPage(): Promise<ReadPageResult> {
    const page = this.requirePage();
    const { text, links } = await page.evaluate(() => {
      const text = document.body?.innerText ?? '';
      const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))
        .map((a) => ({ text: (a.textContent ?? '').trim().slice(0, 120), href: a.href }))
        .filter((link) => link.text.length > 0)
        .slice(0, 100);
      return { text, links };
    });
    const truncated = text.length > MAX_PAGE_TEXT_LENGTH;
    return {
      ...(await this.pageInfo(page)),
      text: truncated ? `${text.slice(0, MAX_PAGE_TEXT_LENGTH)}\n… [truncated]` : text,
      truncated,
      links,
    };
  }

  async pageMeta(): Promise<PageInfo> {
    return this.pageInfo(this.requirePage());
  }

  async screenshot(options: { fullPage?: boolean } = {}): Promise<ScreenshotResult> {
    const page = this.requirePage();
    const buffer = await page.screenshot({ type: 'png', fullPage: options.fullPage ?? false });
    return { data: buffer.toString('base64'), mimeType: 'image/png', bytes: buffer.byteLength };
  }

  async click(selector: string): Promise<ClickResult> {
    const page = this.requirePage();
    const locator = page.locator(selector).first();
    await locator.click({ timeout: this.defaultTimeoutMs });
    const tag = await locator.evaluate((el) => el.tagName.toLowerCase());
    const text = (await locator.innerText().catch(() => '')).slice(0, 200);
    return { selector, tag, text };
  }

  async type(selector: string, text: string): Promise<TypeResult> {
    const page = this.requirePage();
    await page.locator(selector).first().fill(text, { timeout: this.defaultTimeoutMs });
    return { selector, typed: text.length };
  }

  async press(key: string): Promise<{ key: string }> {
    const page = this.requirePage();
    await page.keyboard.press(key);
    return { key };
  }

  async close(): Promise<CloseResult> {
    const wasOpen = this.browser !== null;
    if (this.browser) {
      await this.browser.close();
    }
    this.browser = null;
    this.page = null;
    return { closed: wasOpen };
  }

  private async ensurePage(): Promise<Page> {
    if (this.page && !this.page.isClosed()) {
      return this.page;
    }
    if (!this.browser || !this.browser.isConnected()) {
      this.browser = await chromium.launch({ headless: this.headless });
      // If Chromium crashes or is killed, drop the handles so the next call
      // relaunches cleanly instead of failing forever.
      this.browser.on('disconnected', () => {
        this.browser = null;
        this.page = null;
      });
    }
    this.page = await this.browser.newPage();
    this.page.setDefaultTimeout(this.defaultTimeoutMs);
    // Auto-dismiss JS dialogs (alert/confirm/prompt) so actions never hang.
    this.page.on('dialog', (dialog) => {
      void dialog.dismiss().catch(() => {});
    });
    return this.page;
  }

  private requirePage(): Page {
    if (!this.page || this.page.isClosed()) {
      throw new BrowserNotOpenError();
    }
    return this.page;
  }

  private async pageInfo(page: Page): Promise<PageInfo> {
    return { url: page.url(), title: await page.title() };
  }
}

function parseUrl(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid URL "${url}". Provide an absolute URL such as https://example.com`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Unsupported URL protocol "${parsed.protocol}". Only http and https URLs are allowed.`,
    );
  }
  return parsed;
}
