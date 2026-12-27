import { heroLayout, type HeroBox } from "./sign-in-hero";

// The picture's area on three phones (content width = screen − 48; height = what the form leaves under the logo).
const PHONES = [
  { name: "360×640 (small: the area is at its 188 px minimum)", w: 312, h: 188 },
  { name: "360×820 (the owner's Moto G Stylus)", w: 312, h: 383 },
  { name: "412×915", w: 364, h: 470 },
];

const inside = (b: HeroBox, w: number, h: number) => b.left >= -0.5 && b.top >= -0.5 && b.left + b.width <= w + 0.5 && b.top + b.height <= h + 0.5;
const overlaps = (a: HeroBox, b: HeroBox) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

describe.each(PHONES)("sign-in picture on $name", ({ w, h }) => {
  const l = heroLayout(w, h);

  it("centres the group, the glow and the ring in the area", () => {
    expect(l.cx).toBe(w / 2);
    expect(l.cy).toBe(h / 2);
    expect(Math.abs(l.group.left + l.group.width / 2 - w / 2)).toBeLessThan(2);
    expect(Math.abs(l.group.top + l.group.height / 2 - h / 2)).toBeLessThan(0.5);
  });

  it("keeps every card inside the area, as drawn: Airtime upper right, Bus fare left, Safe-to-Spend in front overlapping both", () => {
    for (const b of Object.values(l.cards)) expect(inside(b, w, h)).toBe(true);
    const { bus, airtime, safe } = l.cards;
    expect(airtime.left).toBeGreaterThan(bus.left);
    expect(airtime.top).toBeLessThan(bus.top);
    expect(safe.top).toBeGreaterThan(airtime.top);
    expect(overlaps(safe, bus)).toBe(true);
    // As drawn, Safe-to-Spend sits just under Airtime (16 px gap at scale 1); it never drifts far from it.
    expect(safe.top - (airtime.top + airtime.height)).toBeLessThan(32 * l.scale);
  });

  it("faint chips sit only in roomy bands, inside the area and clear of the cards", () => {
    if (!l.chips) return;
    for (const c of [l.chips.top, l.chips.bottom]) {
      expect(inside(c, w, h)).toBe(true);
      for (const b of Object.values(l.cards)) expect(overlaps(c, b)).toBe(false);
    }
  });
});

it("small phone: compact (no wider than the area, no chips)", () => {
  const l = heroLayout(312, 188);
  expect(l.group.width).toBeLessThanOrEqual(312);
  expect(l.chips).toBeNull();
});

it("tall phones: the group grows and the picture fills the area", () => {
  const small = heroLayout(312, 188);
  const moto = heroLayout(312, 383);
  const big = heroLayout(364, 470);
  expect(moto.group.height).toBeGreaterThan(small.group.height);
  expect(big.scale).toBeGreaterThan(moto.scale);
  for (const l of [moto, big]) {
    expect(l.chips).not.toBeNull();
    expect(l.ringR * 2).toBeGreaterThan(0.75 * Math.min(l.cx * 2, l.cy * 2));
  }
});
