/**
 * Round-trips a tiny file through the configured storage driver: upload, read, partial read, public link, delete.
 *   pnpm storage:check
 */
import { env } from "./env";
import { storage, storageKey } from "./storage";

// 1×1 transparent PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

const driver = env().STORAGE_DRIVER;
const key = storageKey({ workspaceId: "healthcheck", origin: "generated", kind: "image", ext: "png", id: `check-${Date.now()}` });
const step = async <T>(label: string, run: () => Promise<T>) => {
  try {
    const result = await run();
    console.log(`✓ ${label}`);
    return result;
  } catch (error) {
    const e = error as { message?: string; error?: { message?: string } };
    console.error(`✗ ${label}: ${e.error?.message ?? e.message ?? String(error)}`);
    process.exit(1);
  }
};

console.log(`Storage driver: ${driver}${driver === "cloudinary" ? ` (folder "${env().CLOUDINARY_FOLDER}")` : ""}`);
const s = storage();
await step("connect", () => s.ensureReady());
await step(`upload ${key}`, () => s.put(key, PNG, "image/png"));
await step("read back the same bytes", async () => {
  const back = await s.getBuffer(key);
  if (!back.equals(PNG)) throw new Error(`got ${back.length} bytes, expected ${PNG.length}`);
});
await step("report the size", async () => {
  const size = await s.size(key);
  if (size !== PNG.length) throw new Error(`got ${size}, expected ${PNG.length}`);
});
await step("partial read (video seeking)", async () => {
  const part = await s.get(key, { start: 0, end: 7 });
  const bytes = Buffer.from(await new Response(part.body).arrayBuffer());
  if (!bytes.equals(PNG.subarray(0, 8))) throw new Error(`got ${bytes.length} bytes`);
});
await step("public link for social platforms", async () => {
  const url = await s.publicUrl(key, 300);
  if (!url.startsWith(env().APP_URL)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`link returned ${res.status}`);
  }
});
await step("delete", () => s.delete(key));
console.log("Storage works.");
process.exit(0);
