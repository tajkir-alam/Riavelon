/** `transient` errors (network, 429, 5xx) are worth retrying; everything else needs the owner. */
export class PublishError extends Error {
  constructor(
    message: string,
    readonly transient = false,
  ) {
    super(message);
    this.name = "PublishError";
  }
}

type RequestOptions = RequestInit & { timeoutMs?: number };

export async function request(url: string, { timeoutMs = 60_000, signal, ...init }: RequestOptions = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    return await fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  } catch (error) {
    if (signal?.aborted) throw new PublishError("Publishing was cancelled.", true);
    const reason = timeout.aborted ? "timed out" : error instanceof Error ? error.message : "failed";
    throw new PublishError(`Could not reach ${new URL(url).host} (${reason}).`, true);
  }
}

function pick(body: unknown): string | null {
  if (!body || typeof body !== "object") return typeof body === "string" && body.trim() ? body.trim().slice(0, 300) : null;
  const b = body as Record<string, unknown>;
  const nested = b.error && typeof b.error === "object" ? (b.error as Record<string, unknown>) : null;
  const errors = Array.isArray(b.errors) ? (b.errors[0] as Record<string, unknown> | undefined) : undefined;
  const candidates = [
    nested?.error_user_msg,
    nested?.message,
    typeof b.error === "string" ? b.error : null,
    b.error_description,
    b.message,
    b.description,
    b.detail,
    errors?.message,
    errors?.detail,
    b.title,
  ];
  const found = candidates.find((c): c is string => typeof c === "string" && c.trim().length > 0);
  return found ? found.trim().slice(0, 300) : null;
}

export async function failure(res: Response, service: string): Promise<PublishError> {
  const raw = await res.text().catch(() => "");
  let detail: string | null = null;
  try {
    detail = pick(JSON.parse(raw));
  } catch {
    detail = pick(raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
  }
  const transient = res.status === 429 || res.status >= 500;
  const hint =
    res.status === 401 || res.status === 403
      ? " Reconnect the channel in Settings → Channels."
      : res.status === 413
        ? " The file is larger than this platform accepts."
        : res.status === 429
          ? " The platform is rate limiting; Riavelon will retry."
          : "";
  return new PublishError(`${service} rejected the request (${res.status})${detail ? `: ${detail}` : "."}${hint}`, transient);
}

export async function readJson<T>(res: Response, service: string): Promise<T> {
  if (!res.ok) throw await failure(res, service);
  const text = await res.text();
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new PublishError(`${service} returned an unexpected response.`, true);
  }
}

export function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new PublishError("Publishing was cancelled.", true));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new PublishError("Publishing was cancelled.", true));
    }, { once: true });
  });
}

/** Polls `check` until it returns a value; throws a transient error after `timeoutMs`. */
export async function poll<T>(check: () => Promise<T | null>, { intervalMs = 3000, timeoutMs = 300_000, signal, what }: { intervalMs?: number; timeoutMs?: number; signal?: AbortSignal; what: string }): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await check();
    if (value !== null) return value;
    await sleep(intervalMs, signal);
  }
  throw new PublishError(`${what} took too long to process.`, true);
}

export function blobOf(bytes: Buffer, mime: string) {
  return new Blob([new Uint8Array(bytes)], { type: mime });
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

/** A safe file name with the right extension, for multipart uploads. */
export function fileNameFor(media: { id: string; name: string; mime: string }) {
  const ext = EXT[media.mime] ?? media.mime.split("/")[1] ?? "bin";
  const base = media.name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || media.id;
  return `${base}.${ext}`;
}

export function requireMedia(condition: boolean, message: string) {
  if (!condition) throw new PublishError(message);
}
