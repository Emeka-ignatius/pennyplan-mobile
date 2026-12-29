// The app's entry (package.json "main", M8). It starts the app exactly as expo-router/entry does, then registers the home-screen widget's task handler, which Android
// runs with the app closed (adding, resizing or timing a widget). react-native-android-widget needs the handler
// registered in the entry file: the route files are not loaded when Android starts the app only for a widget.
// First: a kept Light or Dark theme (Settings › Appearance) is applied before anything draws (lib/theme/boot.ts).
import "./lib/theme/boot";
import "expo-router/entry";

import { registerWidgetTaskHandler } from "react-native-android-widget";

import { widgetTaskHandler } from "./lib/widget/task-handler";

registerWidgetTaskHandler(widgetTaskHandler);
