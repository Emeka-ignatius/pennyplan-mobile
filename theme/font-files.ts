import { FAMILY } from "./fonts";

/** The four Inter weights DESIGN.md uses (400, 600, 700, 800), for `useFonts` in the root layout. */
export const FONT_FILES = {
  [FAMILY.regular]: require("../assets/fonts/Inter_400Regular.ttf"),
  [FAMILY.semibold]: require("../assets/fonts/Inter_600SemiBold.ttf"),
  [FAMILY.bold]: require("../assets/fonts/Inter_700Bold.ttf"),
  [FAMILY.extrabold]: require("../assets/fonts/Inter_800ExtraBold.ttf"),
};
