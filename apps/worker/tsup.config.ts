import { cpSync } from "node:fs";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/main.ts"],
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: ["@riavelon/core"],
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
  onSuccess: async () => cpSync("../../packages/core/drizzle", "dist/drizzle", { recursive: true }),
});
