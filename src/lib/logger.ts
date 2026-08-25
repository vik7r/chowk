/**
 * Structured JSON logs to stdout — the format every hosted log pipeline
 * ingests without configuration. Swap the sink for Sentry/Axiom in one place.
 */
type Level = "debug" | "info" | "warn" | "error";

const REDACT = /password|passwordHash|token|tokenHash|secret|authorization|cookie|card|cvv/i;

function scrub(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) =>
      REDACT.test(k) ? [k, "[redacted]"] : [k, scrub(v, depth + 1)],
    ),
  );
}

function emit(level: Level, event: string, context?: Record<string, unknown>) {
  const line = JSON.stringify({
    level,
    event,
    ts: new Date().toISOString(),
    ...(context ? (scrub(context) as object) : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (e: string, c?: Record<string, unknown>) =>
    process.env.NODE_ENV !== "production" && emit("debug", e, c),
  info: (e: string, c?: Record<string, unknown>) => emit("info", e, c),
  warn: (e: string, c?: Record<string, unknown>) => emit("warn", e, c),
  error: (e: string, c?: Record<string, unknown>) => emit("error", e, c),
};
