import pino from "pino";

const level = process.env.LOG_LEVEL ?? "info";

export const logger = pino({
  level,
  base: { service: process.env.RIAVELON_SERVICE ?? "riavelon" },
  redact: { paths: ["*.apiKey", "*.password", "*.token", "*.credentials", "*.authorization"], censor: "[redacted]" },
});

export type Logger = typeof logger;
