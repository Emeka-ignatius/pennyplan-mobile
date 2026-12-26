import { TOKEN_COLOUR_NAMES, colour, tint } from "./colors";
import { colors } from "./tokens";

describe("token colours for icons", () => {
  it("names exactly the colours in tokens.js", () => {
    expect([...TOKEN_COLOUR_NAMES].sort()).toEqual(Object.keys(colors).sort());
  });

  it("tints a token without adding a colour", () => {
    expect(colour("brand")).toBe(colors.brand);
    expect(tint("cat-food", 0.12)).toBe("rgba(194,65,12,0.12)");
  });
});
