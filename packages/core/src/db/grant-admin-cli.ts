/**
 * Promote (or demote with --revoke) an existing account to super admin.
 *   pnpm admin:grant you@company.com
 *   pnpm admin:grant you@company.com --revoke
 */
import { eq } from "drizzle-orm";
import { db, schema } from "./index";

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--"))?.trim().toLowerCase();
const revoke = args.includes("--revoke");

if (!email) {
  console.error("Usage: pnpm admin:grant <email> [--revoke]");
  process.exit(1);
}

const [row] = await db
  .update(schema.user)
  .set({ role: revoke ? "user" : "superadmin" })
  .where(eq(schema.user.email, email))
  .returning({ name: schema.user.name });

if (!row) {
  console.error(`No account found for ${email}. Sign up first, then run this again.`);
  process.exit(1);
}

console.log(revoke ? `✓ ${row.name} (${email}) is no longer a super admin` : `✓ ${row.name} (${email}) is now a super admin. Open /admin`);
process.exit(0);
