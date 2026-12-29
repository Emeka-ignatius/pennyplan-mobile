// The first import in index.js: applies a kept Light or Dark (Settings › Appearance) before anything draws or NativeWind
// reads the colour scheme. Nothing else belongs here.
import { bootAppearance } from "./appearance-store";

bootAppearance();
