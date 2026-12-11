/**
 * Lets the web app's browser uploads reach the S3 bucket (Backblaze B2, Cloudflare R2, AWS S3).
 *   pnpm storage:cors                         uses APP_URL
 *   pnpm storage:cors https://a.example https://b.example
 */
import { env } from "./env";
import { allowBrowserOrigins } from "./storage";

const origins = (process.argv.slice(2).length ? process.argv.slice(2) : [env().APP_URL]).map((o) => new URL(o).origin);
try {
  await allowBrowserOrigins(origins);
  console.log(`✓ Bucket "${env().S3_BUCKET}" accepts browser uploads from ${origins.join(", ")}`);
  process.exit(0);
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}
