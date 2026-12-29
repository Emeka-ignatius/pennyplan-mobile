import { borderRadius, colors, darkColors, fontSize, spacing } from "@/theme/tokens";

import { WIDGET_COLOURS, WIDGET_COLOURS_DARK, WIDGET_RADII, WIDGET_SIZES, WIDGET_TYPE, wc } from "./theme";

const px = (v: string) => Number.parseFloat(v);

describe("widget theme matches theme/tokens.js", () => {
  it.each(Object.entries(WIDGET_COLOURS))("colour %s", (name, hex) => {
    expect(hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(hex).toBe((colors as Record<string, string>)[name]);
  });

  it.each(Object.entries(WIDGET_COLOURS_DARK))("dark colour %s", (name, hex) => {
    expect(hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(hex).toBe((darkColors as Record<string, string>)[name]);
  });

  it("in dark, the buttons change and the Deep Blue card and its white words stay (P5-Widget-Dark)", () => {
    expect(wc("brand", "dark")).toBe("#FB923C");
    expect(wc("on-brand", "dark")).toBe("#0F172A");
    expect(wc("hero", "dark")).toBe(wc("hero"));
    expect(wc("on-hero", "dark")).toBe("#FFFFFF");
  });

  it.each(Object.entries(WIDGET_RADII))("radius %s", (name, dp) => {
    expect(dp).toBe(px((borderRadius as Record<string, string>)[name]));
  });

  it.each(Object.entries(WIDGET_TYPE))("type %s", (name, t) => {
    const [size, rest] = (fontSize as unknown as Record<string, [string, { lineHeight: string; letterSpacing?: string; fontWeight: string }]>)[name];
    expect(t.fontSize).toBe(px(size));
    expect(t.lineHeight).toBe(px(rest.lineHeight));
    expect(t.fontWeight).toBe(rest.fontWeight);
    expect(t.letterSpacing).toBeCloseTo(rest.letterSpacing ? px(rest.letterSpacing) / px(size) : 0, 3);
  });

  it("sizes", () => {
    expect(WIDGET_SIZES.touch).toBe(px(spacing.touch));
    expect(WIDGET_SIZES.gutter).toBe(px(spacing.gutter));
  });
});
