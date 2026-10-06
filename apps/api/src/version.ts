import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Application version reported by /health. Read from package.json at startup so it stays in
 * sync with releases without a build step. Falls back gracefully if the file is unavailable
 * (for example in an unusual container layout).
 */
export const APP_VERSION: string = readVersion();

function readVersion(): string {
  try {
    const raw = readFileSync(join(__dirname, "..", "package.json"), "utf8");
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === "string" ? parsed.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}
