import { TOKEN_COLOUR_NAMES, colour, tint } from "./colors";
import { colors, darkColors, PENDING_WEB, tileAlpha } from "./tokens";

describe("token colours for icons", () => {
  it("names exactly the colours in tokens.js", () => {
    expect([...TOKEN_COLOUR_NAMES].sort()).toEqual(Object.keys(colors).sort());
  });

  it("tints a token without adding a colour", () => {
    expect(colour("brand")).toBe(colors.brand);
    expect(tint("cat-food", 0.12)).toBe("rgba(194,65,12,0.12)");
  });
});

describe("dark", () => {
  it("every dark value belongs to a light token, as a 6- or 8-digit hex", () => {
    for (const [name, hex] of Object.entries(darkColors)) {
      expect(colors).toHaveProperty(name);
      expect(hex).toMatch(/^#[0-9A-F]{6}([0-9A-F]{2})?$/);
    }
  });

  it("colour() and tint() give the dark value in dark, the light one otherwise", () => {
    expect(colour("ink", "dark")).toBe("#F1F5F9");
    expect(colour("brand", "dark")).toBe("#FB923C");
    expect(colour("on-brand", "dark")).toBe("#0F172A");
    expect(colour("hero", "dark")).toBe(colors.hero); // DESIGN.md: Deep Blue in both
    expect(colour("brand-on-dark", "dark")).toBe(colors["brand-on-dark"]); // not in .dark: keeps its light value
    expect(tint("cat-food", 0.18, "dark")).toBe("rgba(251,146,60,0.18)");
    expect(colour("ink", "light")).toBe(colors.ink);
  });

  it("DESIGN.md dark tiles at 18%", () => {
    expect(tileAlpha).toEqual({ light: 0.12, dark: 0.18 });
  });

  it("the owner's 29 Dec contrast tokens match the web's globals.css (web 1d14544), names and values", () => {
    expect([colors["input-border"], darkColors["input-border"]]).toEqual(["#CBD5E1", "#64748B"]);
    expect([colors["selected-border"], darkColors["selected-border"]]).toEqual(["#00000000", "#94A3B8"]);
    expect([colors["chart-bar"], darkColors["chart-bar"]]).toEqual(["#0F172A4D", "#F1F5F959"]);
    expect(colors["input-outline"]).toBeUndefined();
    expect(PENDING_WEB).toEqual([]);
  });
});
