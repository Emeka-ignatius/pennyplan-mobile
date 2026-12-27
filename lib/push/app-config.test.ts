import { readFileSync } from "node:fs";
import { join } from "node:path";

import config, { googleServicesFile } from "@/app.config";

// Firebase's google-services.json (needed on Android for a push token) comes from the GOOGLE_SERVICES_JSON file variable,
// only when set, and is never committed.
describe("google-services.json for push", () => {
  const before = process.env.GOOGLE_SERVICES_JSON;
  afterEach(() => {
    if (before === undefined) delete process.env.GOOGLE_SERVICES_JSON;
    else process.env.GOOGLE_SERVICES_JSON = before;
  });
  const build = () => config({ config: { name: "PennyPlan", slug: "pennyplan", android: { package: "ng.com.pennyplan.app" } } } as never);

  it("is wired from GOOGLE_SERVICES_JSON when it is set", () => {
    process.env.GOOGLE_SERVICES_JSON = "/home/expo/workingdir/google-services.json";
    expect(build().android?.googleServicesFile).toBe("/home/expo/workingdir/google-services.json");
    expect(build().android?.package).toBe("ng.com.pennyplan.app");
  });

  it("is left out when not set, so a build without it still works", () => {
    delete process.env.GOOGLE_SERVICES_JSON;
    expect(build().android).not.toHaveProperty("googleServicesFile");
    process.env.GOOGLE_SERVICES_JSON = "  ";
    expect(build().android).not.toHaveProperty("googleServicesFile");
    expect(googleServicesFile(undefined)).toBeNull();
  });

  it("is never committed", () => {
    const ignored = readFileSync(join(__dirname, "..", "..", ".gitignore"), "utf8").split(/\r?\n/);
    expect(ignored).toContain("google-services.json");
    expect(readFileSync(join(__dirname, "..", "..", "app.json"), "utf8")).not.toContain("googleServicesFile");
  });
});
