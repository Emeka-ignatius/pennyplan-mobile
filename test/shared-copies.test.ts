import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Shared code is copied in byte-identical (spec D5), never edited here. This fails if a copy was changed, or if a file
 * sits in a shared folder without being in the manifest (so it would escape the check). Drift from the SOURCE repos
 * is caught by `pnpm shared:check`.
 */
type Entry = { path: string; source: string; sha256: string };
const root = process.cwd();
const { files } = JSON.parse(readFileSync(path.join(root, "shared-manifest.json"), "utf8")) as { files: Entry[] };
const sha256 = (file: string) => createHash("sha256").update(readFileSync(path.join(root, file))).digest("hex");

describe("shared copies", () => {
  it.each(files.map((f) => [f.path, f] as const))("%s is byte-identical to the copy that was taken", (_path, f) => {
    expect(sha256(f.path)).toBe(f.sha256);
  });

  it("every fixture matches its own recorded .sha256 (the API and web hold the same bytes)", () => {
    const fixtures = files.filter((f) => f.path.startsWith("test/fixtures/") && f.path.endsWith(".json"));
    expect(fixtures.length).toBeGreaterThanOrEqual(4);
    for (const f of fixtures) expect(sha256(f.path)).toBe(readFileSync(path.join(root, f.path.replace(/\.json$/, ".sha256")), "utf8").trim());
  });

  it("every file in a shared folder is in the manifest", () => {
    const listed = new Set(files.map((f) => f.path));
    const walk = (dir: string): string[] =>
      readdirSync(path.join(root, dir)).flatMap((name) => {
        const rel = `${dir}/${name}`;
        return statSync(path.join(root, rel)).isDirectory() ? walk(rel) : [rel];
      });
    const shared = ["test/fixtures", "lib/debts", "lib/business", "lib/messages", "lib/i18n", "lib/tour"].flatMap(walk);
    expect(shared.filter((f) => !listed.has(f))).toEqual([]);
    expect(listed.has("lib/money.ts")).toBe(true);
  });
});
