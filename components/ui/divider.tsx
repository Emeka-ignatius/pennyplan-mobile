import { View } from "react-native";

/** A 1 px hairline in the outline colour (DESIGN.md: dividers). `inset` lines up with row text after a 40 px tile. */
export function Divider({ vertical = false, className }: { vertical?: boolean; className?: string }) {
  return <View accessible={false} importantForAccessibility="no" className={`${vertical ? "h-6 w-px" : "h-px w-full"} bg-pp-outline ${className ?? ""}`} />;
}
