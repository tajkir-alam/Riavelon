import { chromium, type Browser, type Page } from "playwright";
import { env } from "@riavelon/core/env";
import { logger } from "@riavelon/core/logger";

/** A deterministic failure (bad media, empty project) that retrying will not fix. */
export class RenderError extends Error {}

let browserPromise: Promise<Browser> | null = null;

function launch(): Promise<Browser> {
  const promise = chromium
    .launch({ args: ["--autoplay-policy=no-user-gesture-required", "--disable-dev-shm-usage", "--mute-audio", "--hide-scrollbars"] })
    .then((browser) => {
      browser.on("disconnected", () => {
        if (browserPromise === promise) browserPromise = null;
      });
      logger.info({ version: browser.version() }, "render browser launched");
      return browser;
    });
  promise.catch(() => {
    if (browserPromise === promise) browserPromise = null;
  });
  return promise;
}

export function getBrowser(): Promise<Browser> {
  browserPromise ??= launch();
  return browserPromise;
}

export async function closeBrowser(): Promise<void> {
  const pending = browserPromise;
  browserPromise = null;
  if (pending) await (await pending.catch(() => null))?.close().catch(() => {});
}

export function renderPageUrl(kind: "design" | "video", id: string, token: string) {
  const url = new URL(`/render/${kind}/${encodeURIComponent(id)}`, env().RENDER_BASE_URL);
  url.searchParams.set("token", token);
  return url.toString();
}

export function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw new RenderError("The render was cancelled because it took too long.");
}

type PageOptions = {
  viewport: { width: number; height: number };
  signal: AbortSignal;
  /** How long the page may take to load its media and signal readiness. */
  readyTimeoutMs?: number;
  /** Default timeout for each page operation. */
  stepTimeoutMs?: number;
};

/**
 * Opens a render route in a fresh browser context, waits for `document.body.dataset.ready`
 * (or `.error`), runs `fn`, and always tears the context down — including on abort.
 */
export async function withRenderPage<T>(url: string, options: PageOptions, fn: (page: Page) => Promise<T>): Promise<T> {
  throwIfAborted(options.signal);
  const browser = await getBrowser();
  const context = await browser.newContext({ viewport: options.viewport, deviceScaleFactor: 1, colorScheme: "dark" });
  const onAbort = () => void context.close().catch(() => {});
  options.signal.addEventListener("abort", onAbort, { once: true });
  const log = logger.child({ render: new URL(url).pathname });

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(options.stepTimeoutMs ?? 60_000);
    page.on("pageerror", (err) => log.warn({ err }, "render page error"));
    page.on("console", (msg) => {
      if (msg.type() === "error") log.debug({ text: msg.text() }, "render console error");
    });

    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    if (!response || !response.ok()) throw new RenderError(`Render page returned ${response?.status() ?? "no response"}`);
    await waitForReady(page, options.readyTimeoutMs ?? 90_000);
    return await fn(page);
  } catch (error) {
    throwIfAborted(options.signal);
    throw error;
  } finally {
    options.signal.removeEventListener("abort", onAbort);
    await context.close().catch(() => {});
  }
}

export async function waitForReady(page: Page, timeout: number) {
  await page.waitForFunction(() => document.body.dataset.ready === "true" || Boolean(document.body.dataset.error), null, { timeout, polling: 250 });
  const failure = await page.evaluate(() => document.body.dataset.error ?? null);
  if (failure) throw new RenderError(failure);
}

/** Runs a page call; if the page reloaded underneath it (dev servers do), waits for it to be ready again and retries once. */
export async function evaluateResilient<T>(page: Page, call: () => Promise<T>, readyTimeoutMs = 90_000): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/context was destroyed|riavelonVideo|reading 'captureFrame'|navigation/i.test(message) || page.isClosed()) throw error;
    await page.waitForLoadState("domcontentloaded");
    await waitForReady(page, readyTimeoutMs);
    return call();
  }
}

export function decodeDataUrl(dataUrl: string): Buffer {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || !dataUrl.startsWith("data:")) throw new Error("Renderer returned an invalid frame");
  return Buffer.from(dataUrl.slice(comma + 1), "base64");
}
