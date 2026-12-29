import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * `pp-*` colours are CSS variables holding a hex (theme/css-vars.js), so Tailwind's opacity modifier (`bg-pp-on-hero/10`)
 * cannot work and the class would silently draw nothing. Use `usePalette().tint()` instead.
 */
const ROOTS = ["components", "app", "lib"].map((d) => path.join(__dirname, "..", d));
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx|ts)$/.test(name) && !/\.test\./.test(name) ? [p] : [];
  });

describe("no opacity modifier on a pp-* colour", () => {
  it.each(ROOTS.flatMap(files).map((f) => [path.relative(path.join(__dirname, ".."), f), f]))("%s", (_name, file) => {
    expect(readFileSync(file, "utf8").match(/\b(bg|text|border|fill|stroke)-pp-[a-z-]+\/\d+/g) ?? []).toEqual([]);
  });
});
