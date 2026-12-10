import { runMigrations } from "./migrate";

await runMigrations();
console.log("✓ Migrations applied");
process.exit(0);
