import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { getDb } from "./index";

const here = path.dirname(fileURLToPath(import.meta.url));
const candidates = [path.resolve(here, "../../drizzle"), path.resolve(here, "drizzle")];

export const MIGRATIONS_DIR = candidates.find((dir) => existsSync(path.join(dir, "meta/_journal.json"))) ?? candidates[0];

export async function runMigrations(migrationsFolder = process.env.MIGRATIONS_DIR ?? MIGRATIONS_DIR) {
  await migrate(getDb(), { migrationsFolder });
}
