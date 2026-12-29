import { memo } from "react";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";

import { paletteFor } from "@/theme/palette";

/**
 * Penny, the small round coin character drawn on P1-SettingUp (ported from the artboard's inline SVG, viewBox kept).
 * Decorative only: always hidden from screen readers.
 *
 * Colours: the artboard uses #FB923C (body), #B83B0B (body shadow) and #92400E (feet), which are not tokens in the app
 * (DESIGN.md lists #FB923C only as dark mode's `dark-secondary`; see components/ui/pending-decisions.ts item 1). Until
 * the owner adds them, the nearest tokens stand in: body `brand`, shadow and feet `brand-pressed`, arms `brand-hover`.
 * Always the light values, in both themes: DESIGN.md "Illustrations keep their light colours" (artwork, not UI).
 */
export const PennyMascot = memo(function PennyMascot({ width = 64 }: { width?: number }) {
  const { colour } = paletteFor("light");
  const body = colour("brand");
  const shadow = colour("brand-pressed");
  const arm = colour("brand-hover");
  const light = colour("brand-on-dark");
  const ink = colour("navy");
  return (
    <Svg width={width} height={(width * 230) / 200} viewBox="0 0 200 230" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ellipse cx={80} cy={190} rx={15} ry={8} fill={shadow} />
      <Ellipse cx={122} cy={190} rx={15} ry={8} fill={shadow} />
      <Path d="M42 118 Q18 138 28 164" fill="none" stroke={arm} strokeWidth={10} strokeLinecap="round" />
      <Path d="M158 108 Q186 96 176 62" fill="none" stroke={arm} strokeWidth={10} strokeLinecap="round" />
      <Circle cx={176} cy={58} r={8} fill={light} stroke={arm} strokeWidth={3} />
      <Circle cx={100} cy={120} r={64} fill={shadow} />
      <Circle cx={100} cy={112} r={64} fill={body} />
      <Circle cx={100} cy={112} r={51} fill="none" stroke={light} strokeWidth={5} />
      <Ellipse cx={80} cy={106} rx={6.5} ry={8.5} fill={ink} />
      <Ellipse cx={120} cy={106} rx={6.5} ry={8.5} fill={ink} />
      <Path d="M82 126 Q100 142 118 126" fill="none" stroke={ink} strokeWidth={4.5} strokeLinecap="round" />
    </Svg>
  );
});
