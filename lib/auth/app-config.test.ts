import config, { appLinkHost } from "@/app.config";

describe("Android App Links for the email link", () => {
  const before = process.env.EXPO_PUBLIC_WEB_URL;
  afterEach(() => {
    process.env.EXPO_PUBLIC_WEB_URL = before;
  });

  it("takes the host from EXPO_PUBLIC_WEB_URL (https only), never a hard-coded domain", () => {
    expect(appLinkHost("https://www.example.ng/")).toBe("www.example.ng");
    expect(appLinkHost("http://www.example.ng")).toBeNull();
    expect(appLinkHost("")).toBeNull();
    expect(appLinkHost(undefined)).toBeNull();
  });

  it("adds a verified filter for /sign-in/confirm only", () => {
    process.env.EXPO_PUBLIC_WEB_URL = "https://www.example.ng";
    const out = config({ config: { name: "PennyPlan", slug: "pennyplan", android: { package: "ng.com.pennyplan.app" } } } as never);
    expect(out.android?.intentFilters).toEqual([
      { action: "VIEW", autoVerify: true, data: [{ scheme: "https", host: "www.example.ng", pathPrefix: "/sign-in/confirm" }], category: ["BROWSABLE", "DEFAULT"] },
    ]);
  });

  it("adds no filter when the website is not set", () => {
    process.env.EXPO_PUBLIC_WEB_URL = "";
    const out = config({ config: { name: "PennyPlan", slug: "pennyplan", android: {} } } as never);
    expect(out.android?.intentFilters).toEqual([]);
  });
});
