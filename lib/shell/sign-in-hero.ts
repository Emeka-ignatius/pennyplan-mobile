/**
 * Where the sign-in picture's parts go (P1-SignIn), worked out from the size of its area so the group is centred and
 * fills tall phones in proportion while staying compact on small ones. Pure, so the maths is tested without a phone.
 *
 * The artboard draws a 312 × 156 group: Airtime upper right, Bus fare left, the white Safe-to-Spend card in front,
 * overlapping both. Here the group is centred in the area; it grows with the area's height (capped by its width, so
 * nothing leaves the screen) and opens up a little vertically on tall phones (never so far that the cards stop
 * overlapping). The glow and ring sit at the area's centre. On tall areas two faint splash chips fill the bands above
 * and below the group.
 */

/** The artboard group and cards (px at scale 1). Heights are the drawn cards' heights. */
export const HERO_GROUP = { width: 312, height: 156 } as const;
const CARD = {
  bus: { w: 168, h: 62, cx: -72, cy: -13 },
  airtime: { w: 168, h: 62, cx: 72, cy: -47 },
  safe: { w: 212, h: 76, cx: -2, cy: 38 },
} as const;
export type HeroCard = keyof typeof CARD;
/** A splash chip's box (approximate: 34 px tall, short words). */
const CHIP = { w: 96, h: 34 };
/** The space the screen's side padding gives the glow and ring (StageScreen: 24 px each side). */
export const HERO_BLEED = 24;

export interface HeroBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface HeroLayout {
  /** the area's centre (the group's, the glow's and the ring's) */
  cx: number;
  cy: number;
  /** how much the cards are scaled (1 = as drawn) */
  scale: number;
  /** each card's box at its scaled size, in the area's coordinates (before its small tilt) */
  cards: Record<HeroCard, HeroBox>;
  /** the box around all three cards */
  group: HeroBox;
  ringR: number;
  glowR: number;
  /** the faint chips: one in the band above the group (left), one below (right); none when the area is short */
  chips: { top: HeroBox; bottom: HeroBox } | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The picture's layout for an area `width` × `height` (the content width, i.e. the screen minus 48 px). */
export function heroLayout(width: number, height: number): HeroLayout {
  const cx = width / 2;
  const cy = height / 2;
  // Scale with the height (the group fills about 65–75% of a tall area), never wider than the area, never tiny.
  const scale = clamp(Math.min(width / HERO_GROUP.width, height / 200), 0.85, 1.2);
  // Open the group up vertically on tall areas, at most 15% (the Safe-to-Spend card still overlaps both).
  const spread = clamp(((0.7 * height) / scale - 69) / 85, 1, 1.15);

  const box = (k: HeroCard): HeroBox => {
    const c = CARD[k];
    const w = c.w * scale;
    const h = c.h * scale;
    return { left: cx + c.cx * scale - w / 2, top: cy + c.cy * spread * scale - h / 2, width: w, height: h };
  };
  const cards = { bus: box("bus"), airtime: box("airtime"), safe: box("safe") };
  const all = Object.values(cards);
  const left = Math.min(...all.map((b) => b.left));
  const top = Math.min(...all.map((b) => b.top));
  const right = Math.max(...all.map((b) => b.left + b.width));
  const bottom = Math.max(...all.map((b) => b.top + b.height));
  // Centre the group itself (the drawn offsets are not quite symmetric vertically).
  const dy = cy - (top + bottom) / 2;
  for (const b of all) b.top += dy;
  const group = { left, top: top + dy, width: right - left, height: bottom - top };

  const ringR = Math.max(60, Math.min((width + HERO_BLEED) / 2, height / 2 - 4));
  const glowR = ringR * 1.3;

  // The bands above and below the group: a chip goes in the middle of each when both are roomy.
  const band = (height - group.height) / 2;
  const chips =
    band >= CHIP.h + 32
      ? {
          top: { left: width * 0.04, top: band / 2 - CHIP.h / 2, width: CHIP.w, height: CHIP.h },
          bottom: { left: width * 0.96 - CHIP.w, top: height - band / 2 - CHIP.h / 2, width: CHIP.w, height: CHIP.h },
        }
      : null;

  return { cx, cy, scale, cards, group, ringR, glowR, chips };
}
