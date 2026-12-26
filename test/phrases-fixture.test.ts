import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * phrases.v1.json is the API parser's fixture. The web has no parser preview yet, so nothing in the app runs it;
 * it is here so the parser preview, when it is written, is tested against the API's exact bytes (spec section 2).
 */
const FIXTURE = path.join(process.cwd(), "test", "fixtures", "phrases.v1.json");

describe("phrases.v1.json", () => {
  it("matches its recorded checksum (the API repo holds a byte-identical copy)", () => {
    const recorded = readFileSync(FIXTURE.replace(".json", ".sha256"), "utf8").trim();
    expect(createHash("sha256").update(readFileSync(FIXTURE)).digest("hex")).toBe(recorded);
  });

  it("parses, and has cases", () => {
    const fixture = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<string, unknown>;
    expect(Object.keys(fixture).length).toBeGreaterThan(0);
  });
});
