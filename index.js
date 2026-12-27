// The app's entry once package.json's "main" points here (M8; until then "main" is "expo-router/entry" and this file is
// not used). It starts the app exactly as before, then registers the home-screen widget's task handler, which Android
// runs with the app closed (adding, resizing or timing a widget). react-native-android-widget needs the handler
// registered in the entry file: the route files are not loaded when Android starts the app only for a widget.
import "expo-router/entry";

import { registerWidgetTaskHandler } from "react-native-android-widget";

import { widgetTaskHandler } from "./lib/widget/task-handler";

registerWidgetTaskHandler(widgetTaskHandler);
