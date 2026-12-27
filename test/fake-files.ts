/**
 * A stand-in for expo-file-system's `File` and `Paths.cache`, for the capture tests: sizes can be set per file, and every
 * deletion is recorded. Use: `jest.mock("expo-file-system", () => jest.requireActual<typeof import("@/test/fake-files")>("@/test/fake-files").fileSystem);`
 */
export const files = { sizes: new Map<string, number>(), deleted: [] as string[] };

export function resetFiles() {
  files.sizes.clear();
  files.deleted.length = 0;
}

class FakeFile {
  uri: string;
  constructor(uri: string) {
    this.uri = uri;
  }
  get exists() {
    return !files.deleted.includes(this.uri);
  }
  get size() {
    return files.sizes.get(this.uri) ?? 300_000;
  }
  delete() {
    files.deleted.push(this.uri);
  }
}

export const fileSystem = { Paths: { cache: { uri: "file:///cache/" } }, File: FakeFile };
