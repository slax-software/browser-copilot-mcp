import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import {
  chromium,
  type Browser,
  type BrowserContext,
  type ConsoleMessage,
  type Locator,
  type Page,
} from 'playwright';

export interface BrowserControllerOptions {
  /** Run Chromium without a visible window. Defaults to true. */
  headless?: boolean;
  /** Timeout for navigation and element actions, in milliseconds. */
  defaultTimeoutMs?: number;
  /** Allow navigation to localhost/private network addresses. */
  allowPrivateNetwork?: boolean;
  /** Browser channel to use, e.g. "chrome" or "msedge" (defaults to bundled Chromium). */
  channel?: string;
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

export interface SnapshotNode {
  ref: string;
  role: string;
  name: string;
  value?: string;
  disabled?: boolean;
}

export interface SnapshotResult extends PageInfo {
  nodes: SnapshotNode[];
  hint: string;
}

export interface FormField {
  selector: string;
  tag: string;
  type: string;
  label: string;
  value: string;
  required: boolean;
  disabled: boolean;
}

export interface FormsResult extends PageInfo {
  fields: FormField[];
}

export interface ScreenshotResult {
  data: string;
  mimeType: 'image/png';
  bytes: number;
}

export interface ClickResult extends PageInfo {
  selector: string;
  tag: string;
  text: string;
}

export interface TypeResult extends PageInfo {
  selector: string;
  typed: number;
}

export interface ConsoleEntry {
  kind: 'console' | 'pageerror' | 'dialog';
  level?: string;
  text: string;
  at: string;
}

export interface TableResult {
  selector: string;
  headers: string[];
  rows: string[][];
  rowCount: number;
}

export interface SavePageResult {
  saved: boolean;
  path: string;
  format: 'markdown' | 'html';
  bytes: number;
}

export interface StateResult {
  saved?: boolean;
  loaded?: boolean;
  path: string;
}

export interface CloseResult {
  closed: boolean;
}

export interface ViewportResult {
  width: number;
  height: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_PAGE_TEXT_LENGTH = 20_000;
const MAX_LOG_ENTRIES = 200;
const MAX_SNAPSHOT_NODES = 200;

export class BrowserNotOpenError extends Error {
  constructor() {
    super('No browser page is open. Call the "open" tool with a URL first.');
    this.name = 'BrowserNotOpenError';
  }
}

/**
 * Owns a single Playwright Chromium instance, context and page.
 *
 * The browser is launched lazily on first use and reused across tool calls.
 * Only `http:` and `https:` URLs are allowed, and private-network addresses
 * are refused unless explicitly opted in.
 */
export class BrowserController {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private storageStatePath: string | null = null;
  private readonly logs: ConsoleEntry[] = [];
  private readonly instrumented = new WeakSet<Page>();
  private readonly headless: boolean;
  private readonly defaultTimeoutMs: number;
  private readonly allowPrivateNetwork: boolean;
  private readonly channel: string | undefined;

  constructor(options: BrowserControllerOptions = {}) {
    this.headless = options.headless ?? true;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.allowPrivateNetwork = options.allowPrivateNetwork ?? false;
    this.channel = options.channel;
  }

  /**
   * Build a controller from environment variables:
   * - `HEADLESS=false` shows the browser window (default: headless)
   * - `BROWSER_TIMEOUT_MS` overrides the action timeout
   * - `ALLOW_PRIVATE_NETWORK=true` permits localhost/LAN URLs
   * - `BROWSER_CHANNEL=chrome|msedge` uses an installed browser
   */
  static fromEnv(env: NodeJS.ProcessEnv = process.env): BrowserController {
    const headless = env.HEADLESS?.trim().toLowerCase() !== 'false';
    const timeout = Number(env.BROWSER_TIMEOUT_MS);
    return new BrowserController({
      headless,
      defaultTimeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : undefined,
      allowPrivateNetwork: env.ALLOW_PRIVATE_NETWORK?.trim().toLowerCase() === 'true',
      channel: env.BROWSER_CHANNEL?.trim() || undefined,
    });
  }

  get isOpen(): boolean {
    return this.page !== null && !this.page.isClosed();
  }

  get headlessMode(): boolean {
    return this.headless;
  }

  async open(url: string): Promise<NavigationResult> {
    const parsed = this.parseUrl(url);
    const page = await this.ensurePage();
    const response = await page.goto(parsed.toString(), {
      waitUntil: 'domcontentloaded',
      timeout: this.defaultTimeoutMs,
    });
    return { ...(await this.pageInfo(page)), status: response?.status() ?? null };
  }

  async goBack(): Promise<NavigationResult> {
    const page = this.requirePage();
    const response = await page.goBack({
      waitUntil: 'domcontentloaded',
      timeout: this.defaultTimeoutMs,
    });
    return { ...(await this.pageInfo(page)), status: response?.status() ?? null };
  }

  async reload(): Promise<NavigationResult> {
    const page = this.requirePage();
    const response = await page.reload({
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

  /**
   * Build a compact accessibility-style outline of the page. Interactive
   * elements get a `data-bcp-ref` attribute (e1, e2, …) so later actions can
   * target them by ref instead of a fragile CSS selector.
   */
  async snapshot(): Promise<SnapshotResult> {
    const page = this.requirePage();
    const nodes = await page.evaluate((max) => {
      document
        .querySelectorAll('[data-bcp-ref]')
        .forEach((el) => el.removeAttribute('data-bcp-ref'));
      const selector =
        'a, button, input, select, textarea, summary, [role], h1, h2, h3, h4, h5, h6';
      const out: Array<{
        ref: string;
        role: string;
        name: string;
        value?: string;
        disabled?: boolean;
      }> = [];
      let count = 0;
      for (const el of Array.from(document.querySelectorAll(selector))) {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (rect.width + rect.height === 0) continue;
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        const tag = el.tagName.toLowerCase();
        const html = el as HTMLElement;
        const input = el as HTMLInputElement;
        const role =
          el.getAttribute('role') ??
          (tag === 'a'
            ? 'link'
            : tag === 'button'
              ? 'button'
              : tag === 'input'
                ? input.type === 'checkbox'
                  ? 'checkbox'
                  : input.type === 'radio'
                    ? 'radio'
                    : ['submit', 'button'].includes(input.type)
                      ? 'button'
                      : 'textbox'
                : tag === 'select'
                  ? 'combobox'
                  : tag === 'textarea'
                    ? 'textbox'
                    : /^h[1-6]$/.test(tag)
                      ? 'heading'
                      : tag);
        const name = (
          el.getAttribute('aria-label') ??
          html.innerText ??
          input.placeholder ??
          el.getAttribute('title') ??
          el.getAttribute('name') ??
          ''
        )
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 100);
        count += 1;
        const ref = `e${count}`;
        el.setAttribute('data-bcp-ref', ref);
        const node: (typeof out)[number] = { ref, role, name };
        if (tag === 'input' || tag === 'textarea' || tag === 'select') {
          node.value = String(input.value ?? '').slice(0, 100);
        }
        if (input.disabled) node.disabled = true;
        out.push(node);
        if (out.length >= max) break;
      }
      return out;
    }, MAX_SNAPSHOT_NODES);
    return {
      ...(await this.pageInfo(page)),
      nodes,
      hint: 'Target elements by ref (e.g. "e12") with click/type/hover/select_option, or by CSS selector.',
    };
  }

  async listForms(): Promise<FormsResult> {
    const page = this.requirePage();
    const fields = await page.evaluate(() => {
      const selector = 'input, select, textarea';
      const out: Array<{
        selector: string;
        tag: string;
        type: string;
        label: string;
        value: string;
        required: boolean;
        disabled: boolean;
      }> = [];
      for (const el of Array.from(
        document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
          selector,
        ),
      )) {
        const tag = el.tagName.toLowerCase();
        const type = tag === 'input' ? el.type : tag;
        if (type === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width + rect.height === 0) continue;
        const id = el.id ? `#${CSS.escape(el.id)}` : '';
        const byName = el.name ? `${tag}[name="${el.name}"]` : '';
        const label = (
          el.labels?.[0]?.textContent ??
          el.getAttribute('aria-label') ??
          el.getAttribute('placeholder') ??
          ''
        )
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 80);
        out.push({
          selector: id || byName || tag,
          tag,
          type,
          label,
          value: String(el.value ?? '').slice(0, 100),
          required: el.required,
          disabled: el.disabled,
        });
        if (out.length >= 100) break;
      }
      return out;
    });
    return { ...(await this.pageInfo(page)), fields };
  }

  async pageMeta(): Promise<PageInfo> {
    return this.pageInfo(this.requirePage());
  }

  async screenshot(
    options: { fullPage?: boolean; selector?: string } = {},
  ): Promise<ScreenshotResult> {
    const page = this.requirePage();
    const buffer = options.selector
      ? await this.resolveTarget(options.selector).screenshot({ type: 'png' })
      : await page.screenshot({ type: 'png', fullPage: options.fullPage ?? false });
    return { data: buffer.toString('base64'), mimeType: 'image/png', bytes: buffer.byteLength };
  }

  async click(target: string): Promise<ClickResult> {
    const page = this.requirePage();
    const locator = this.resolveTarget(target).first();
    const before = this.page;
    await locator.waitFor({ timeout: this.defaultTimeoutMs });
    const tag = await locator.evaluate((el) => el.tagName.toLowerCase()).catch(() => 'unknown');
    const text = (await locator.innerText().catch(() => '')).slice(0, 200);
    await locator.click({ timeout: this.defaultTimeoutMs });
    await this.settle(before);
    const current = this.page ?? page;
    return { ...(await this.pageInfo(current)), selector: target, tag, text };
  }

  async hover(target: string): Promise<PageInfo & { selector: string }> {
    const page = this.requirePage();
    await this.resolveTarget(target).first().hover({ timeout: this.defaultTimeoutMs });
    return { ...(await this.pageInfo(page)), selector: target };
  }

  async type(target: string, text: string, slowly = false): Promise<TypeResult> {
    const page = this.requirePage();
    const locator = this.resolveTarget(target).first();
    if (slowly) {
      await locator.click({ timeout: this.defaultTimeoutMs });
      await locator.pressSequentially(text, { timeout: this.defaultTimeoutMs });
    } else {
      await locator.fill(text, { timeout: this.defaultTimeoutMs });
    }
    return { ...(await this.pageInfo(page)), selector: target, typed: text.length };
  }

  async selectOption(
    target: string,
    value: string,
  ): Promise<PageInfo & { selector: string; selected: string[] }> {
    const page = this.requirePage();
    const selected = await this.resolveTarget(target).first().selectOption(value, {
      timeout: this.defaultTimeoutMs,
    });
    const values = selected.map((option) => String(option));
    return { ...(await this.pageInfo(page)), selector: target, selected: values };
  }

  async press(key: string): Promise<{ key: string }> {
    const page = this.requirePage();
    const before = this.page;
    await page.keyboard.press(key);
    await this.settle(before);
    return { key };
  }

  async waitFor(options: { selector?: string; text?: string; timeoutMs?: number }): Promise<{
    matched: 'selector' | 'text';
    target: string;
  }> {
    const page = this.requirePage();
    const timeout = options.timeoutMs ?? this.defaultTimeoutMs;
    if (options.selector) {
      await page.locator(options.selector).first().waitFor({ timeout });
      return { matched: 'selector', target: options.selector };
    }
    if (options.text) {
      await page.getByText(options.text).first().waitFor({ timeout });
      return { matched: 'text', target: options.text };
    }
    throw new Error('wait_for needs either a "selector" or a "text" to wait for.');
  }

  async extractTable(selector: string): Promise<TableResult> {
    const rows = await this.resolveTarget(selector)
      .first()
      .evaluate((table) => {
        const out: string[][] = [];
        for (const tr of Array.from(table.querySelectorAll('tr'))) {
          const cells = Array.from(tr.querySelectorAll('th,td')).map((c) =>
            (c.textContent ?? '').trim().replace(/\s+/g, ' '),
          );
          if (cells.length > 0) out.push(cells);
        }
        return out;
      });
    const [headers = [], ...body] = rows;
    return { selector, headers, rows: body, rowCount: body.length };
  }

  consoleLogs(options: { clear?: boolean } = {}): { entries: ConsoleEntry[]; total: number } {
    const entries = [...this.logs];
    if (options.clear) {
      this.logs.length = 0;
    }
    return { entries, total: entries.length };
  }

  async saveState(inputPath: string): Promise<StateResult> {
    this.requirePage();
    const path = resolveWorkspacePath(inputPath);
    await mkdir(dirname(path), { recursive: true });
    await this.context?.storageState({ path });
    return { saved: true, path };
  }

  async loadState(inputPath: string): Promise<StateResult> {
    const path = resolveWorkspacePath(inputPath);
    await access(path).catch(() => {
      throw new Error(`State file not found: ${path}`);
    });
    await this.close();
    this.storageStatePath = path;
    return { loaded: true, path };
  }

  async savePage(
    inputPath: string,
    format: 'markdown' | 'html' = 'markdown',
  ): Promise<SavePageResult> {
    const page = this.requirePage();
    const path = resolveWorkspacePath(inputPath);
    const content =
      format === 'html'
        ? await page.content()
        : `# ${await page.title()}\n\n${page.url()}\n\n${await page.evaluate(() => document.body?.innerText ?? '')}\n`;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, 'utf8');
    return { saved: true, path, format, bytes: Buffer.byteLength(content, 'utf8') };
  }

  async setViewport(width: number, height: number): Promise<ViewportResult> {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 100 ||
      height < 100 ||
      width > 5000 ||
      height > 5000
    ) {
      throw new Error('Viewport must be integers between 100 and 5000 pixels.');
    }
    const page = await this.ensurePage();
    await page.setViewportSize({ width, height });
    return { width, height };
  }

  async close(): Promise<CloseResult> {
    const wasOpen = this.browser !== null;
    if (this.browser) {
      await this.browser.close();
    }
    this.browser = null;
    this.context = null;
    this.page = null;
    return { closed: wasOpen };
  }

  // ---------------------------------------------------------------- internals

  private async ensurePage(): Promise<Page> {
    if (this.page && !this.page.isClosed()) {
      return this.page;
    }
    if (!this.browser || !this.browser.isConnected()) {
      this.browser = await chromium.launch({
        headless: this.headless,
        ...(this.channel ? { channel: this.channel } : {}),
      });
      // If Chromium crashes or is killed, drop the handles so the next call
      // relaunches cleanly instead of failing forever.
      this.browser.on('disconnected', () => {
        this.browser = null;
        this.context = null;
        this.page = null;
      });
    }
    this.context = await this.browser.newContext({
      ...(this.storageStatePath ? { storageState: this.storageStatePath } : {}),
    });
    const page = await this.context.newPage();
    this.instrument(page);
    this.page = page;
    return page;
  }

  private instrument(page: Page): void {
    if (this.instrumented.has(page)) {
      return;
    }
    this.instrumented.add(page);
    page.setDefaultTimeout(this.defaultTimeoutMs);
    // Auto-dismiss JS dialogs (alert/confirm/prompt) so actions never hang,
    // but keep what they said so the agent can react to it.
    page.on('dialog', (dialog) => {
      this.pushLog({ kind: 'dialog', text: `${dialog.type()}: ${dialog.message()}`.slice(0, 500) });
      void dialog.dismiss().catch(() => {});
    });
    page.on('console', (message: ConsoleMessage) => {
      this.pushLog({ kind: 'console', level: message.type(), text: message.text().slice(0, 500) });
    });
    page.on('pageerror', (error) => {
      this.pushLog({ kind: 'pageerror', text: String(error.message).slice(0, 500) });
    });
    // Adopt popups (e.g. target="_blank" links) as the new working page.
    page.on('popup', (popup) => {
      this.instrument(popup);
      this.page = popup;
    });
  }

  /** If an action switched pages (popup), wait for the new page to be usable. */
  private async settle(before: Page | null): Promise<void> {
    if (this.page && this.page !== before) {
      await this.page.waitForLoadState('domcontentloaded').catch(() => {});
    }
  }

  private pushLog(entry: Omit<ConsoleEntry, 'at'>): void {
    this.logs.push({ ...entry, at: new Date().toISOString() });
    if (this.logs.length > MAX_LOG_ENTRIES) {
      this.logs.splice(0, this.logs.length - MAX_LOG_ENTRIES);
    }
  }

  private resolveTarget(target: string): Locator {
    const page = this.requirePage();
    if (/^e\d+$/.test(target)) {
      return page.locator(`[data-bcp-ref="${target}"]`);
    }
    return page.locator(target);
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

  private parseUrl(url: string): URL {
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
    if (!this.allowPrivateNetwork && isPrivateHost(parsed.hostname)) {
      throw new Error(
        `Refusing to open private-network URL "${parsed.hostname}". Set ALLOW_PRIVATE_NETWORK=true to allow localhost/LAN addresses.`,
      );
    }
    return parsed;
  }
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1' || host === '[::1]') {
    return true;
  }
  return /^(0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+)$/.test(
    host,
  );
}

/** Resolve a user-supplied path, refusing anything outside the workspace. */
function resolveWorkspacePath(input: string): string {
  const base = process.cwd();
  const full = resolve(base, input);
  if (full !== base && !full.startsWith(base + sep)) {
    throw new Error(
      `Path "${input}" is outside the workspace (${base}). Only workspace-relative paths are allowed.`,
    );
  }
  return full;
}
