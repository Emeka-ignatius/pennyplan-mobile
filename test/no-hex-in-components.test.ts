import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * DESIGN.md / CLAUDE.md: colours come from theme/tokens.js only. Lint has the same rule; this test also catches a hex
 * value in a file lint skips (and in .js). Comments may name a hex value when they explain a token.
 */
const ROOTS = ["components", "app"].map((d) => path.join(__dirname, "..", d));
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|js|jsx)$/.test(name) ? [p] : [];
  });
const withoutComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("no hex colours in components", () => {
  it.each(ROOTS.flatMap(files).map((f) => [path.relative(path.join(__dirname, ".."), f), f]))("%s", (_name, file) => {
    const code = withoutComments(readFileSync(file, "utf8"));
    expect(code.match(/["'`][^"'`\n]*#[0-9a-fA-F]{3,8}\b[^"'`\n]*["'`]/g) ?? []).toEqual([]);
  });
});
