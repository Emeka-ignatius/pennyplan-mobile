/**
 * Jest stand-in for expo-image-manipulator's `ImageManipulator.manipulate(uri).resize(…).renderAsync()` then
 * `image.saveAsync(…)`. Every call is recorded in `__manipulator.calls`; each save makes a new cache file name.
 */
export enum SaveFormat {
  JPEG = "jpeg",
  PNG = "png",
  WEBP = "webp",
}
export const __manipulator = {
  calls: [] as { op: string; arg?: unknown }[],
  failRender: false,
  saved: 0,
};
export function __resetManipulator() {
  __manipulator.calls.length = 0;
  __manipulator.failRender = false;
  __manipulator.saved = 0;
}
export const ImageManipulator = {
  manipulate: jest.fn((uri: string) => {
    __manipulator.calls.push({ op: "manipulate", arg: uri });
    const context = {
      resize: (size: unknown) => {
        __manipulator.calls.push({ op: "resize", arg: size });
        return context;
      },
      renderAsync: async () => {
        if (__manipulator.failRender) throw new Error("cannot draw");
        return {
          width: 0,
          height: 0,
          saveAsync: async (options: unknown) => {
            __manipulator.calls.push({ op: "save", arg: options });
            __manipulator.saved += 1;
            return { uri: `file:///cache/ImageManipulator/shrunk-${__manipulator.saved}.jpg`, width: 0, height: 0 };
          },
          release: () => undefined,
        };
      },
      release: () => undefined,
    };
    return context;
  }),
};
