// Screens never send the outbox themselves: after a write they call `requestSync()` (lib/auth/phone.ts), which keeps the sync mark
// and the "Please sign in" handling right. `sendNow` (lib/offline-sync/runtime.ts) is not for screens (lib/offline-sync/CLAUDE.md).
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

const ROOT = join(__dirname, "..", "..");
const SCREEN_LEVEL = ["app", "components", join("lib", "queries")];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("screens and their query files never call sendNow", () => {
  it("finds the files to check", () => {
    expect(SCREEN_LEVEL.flatMap((d) => sourceFiles(join(ROOT, d))).length).toBeGreaterThan(50);
  });

  it("no screen-level file names sendNow (use requestSync from lib/auth/phone.ts)", () => {
    const offenders = SCREEN_LEVEL.flatMap((d) => sourceFiles(join(ROOT, d)))
      .filter((file) => /\bsendNow\b/.test(readFileSync(file, "utf8")))
      .map((file) => relative(ROOT, file).replace(/\\/g, "/"));
    expect(offenders).toEqual([]);
  });
});
