/**
 * Jest stand-in for react-native-android-widget (used automatically). The widget pieces are the library's own (plain
 * functions that describe a widget), and `buildWidgetTree` is its own too, so tests check the real description Android
 * would get. Only the native calls are fakes: `requestWidgetUpdate` records the picture it was asked to draw.
 */
/* eslint-disable @typescript-eslint/no-require-imports */

export const { FlexWidget } = require("react-native-android-widget/lib/commonjs/widgets/FlexWidget");
export const { TextWidget } = require("react-native-android-widget/lib/commonjs/widgets/TextWidget");
export const { SvgWidget } = require("react-native-android-widget/lib/commonjs/widgets/SvgWidget");
export const { IconWidget } = require("react-native-android-widget/lib/commonjs/widgets/IconWidget");
export const { buildWidgetTree } = require("react-native-android-widget/lib/commonjs/api/build-widget-tree");

export const drawn: { widgetName: string; tree: unknown }[] = [];
export const requestWidgetUpdate = jest.fn(async ({ widgetName, renderWidget }: { widgetName: string; renderWidget: (info: unknown) => unknown }) => {
  const jsx = await renderWidget({ widgetName, widgetId: 1, width: 320, height: 180, screenInfo: { screenHeightDp: 800, screenWidthDp: 360, density: 2, densityDpi: 320, fontScale: 1 } });
  drawn.push({ widgetName, tree: buildWidgetTree(jsx) });
});
export const registerWidgetTaskHandler = jest.fn();
export const requestWidgetUpdateById = jest.fn(async () => undefined);
export const getWidgetInfo = jest.fn(async () => []);
