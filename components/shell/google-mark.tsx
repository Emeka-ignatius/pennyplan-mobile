import { View } from "react-native";
import { SvgXml } from "react-native-svg";

import { GOOGLE_MARK_XML } from "@/assets/brand/google-mark";

/** Google's "G" in a white circle, for the "Continue with Google" button (P1-SignIn). Decorative: the button has words. */
export function GoogleMark() {
  return (
    <View className="h-[30px] w-[30px] items-center justify-center rounded-full bg-pp-surface" importantForAccessibility="no-hide-descendants">
      <SvgXml xml={GOOGLE_MARK_XML} width={18} height={18} />
    </View>
  );
}
