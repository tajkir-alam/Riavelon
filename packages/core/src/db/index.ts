import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

function createDb() {
  const client = postgres(env().DATABASE_URL, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    // Transaction poolers (Supabase on port 6543, PgBouncer) do not support prepared statements.
    prepare: process.env.DATABASE_PREPARE !== "false",
    ssl: process.env.DATABASE_SSL === "require" ? "require" : undefined,
    idle_timeout: 30,
    connect_timeout: 10,
    onnotice: () => {},
  });
  return drizzle(client, { schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof createDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

const globalForDb = globalThis as unknown as { __riavelonDb?: Db };

export function getDb(): Db {
  globalForDb.__riavelonDb ??= createDb();
  return globalForDb.__riavelonDb;
}

export const db = new Proxy({} as Db, {
  get(_, prop) {
    const target = getDb() as unknown as Record<string | symbol, unknown>;
    const value = target[prop];
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
  },
});

export { schema };
