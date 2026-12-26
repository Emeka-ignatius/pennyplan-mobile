#!/usr/bin/env sh
# Rebuilds assets/fonts/Inter_*.ttf: Inter subset to Latin (with the extended ranges Yoruba, Igbo and Hausa need later)
# plus the Naira sign (U+20A6), keeping tabular figures (tnum). DESIGN.md "Typography": one family, subset, four weights.
# Needs Python with fontTools (pip install fonttools) and `pnpm install` (the source files come from @expo-google-fonts/inter).
set -e
cd "$(dirname "$0")/.."
for w in 400Regular 600SemiBold 700Bold 800ExtraBold; do
  python -m fontTools.subset "node_modules/@expo-google-fonts/inter/$w/Inter_$w.ttf" \
    --unicodes="U+0020-007E,U+00A0-00FF,U+0100-017F,U+0180-024F,U+0300-036F,U+1E00-1EFF,U+2010-2027,U+2030-203A,U+20A6,U+2212,U+2192,U+2190" \
    --layout-features="kern,liga,calt,tnum,ccmp,locl,mark,mkmk,case" \
    --output-file="assets/fonts/Inter_$w.ttf"
done
