/**
 * Jest stand-in for expo-image-picker. Tests set `__picker.next` (what the camera / picker returns) and `__permission`
 * (the camera's answers). Nothing opens.
 */
type Answer = { granted: boolean; canAskAgain: boolean; status: string };
export const __permission: { now: Answer; afterAsk: Answer } = {
  now: { granted: false, canAskAgain: true, status: "undetermined" },
  afterAsk: { granted: true, canAskAgain: true, status: "granted" },
};
const photo = () => ({ canceled: false, assets: [{ uri: "file:///cache/ImagePicker/photo-1.jpg", width: 3000, height: 4000, type: "image", mimeType: "image/jpeg" }] });
export const __picker: { next: unknown } = { next: photo() };
export function __resetPicker() {
  __permission.now = { granted: false, canAskAgain: true, status: "undetermined" };
  __permission.afterAsk = { granted: true, canAskAgain: true, status: "granted" };
  __picker.next = photo();
}
export const getCameraPermissionsAsync = jest.fn(async () => __permission.now);
export const requestCameraPermissionsAsync = jest.fn(async () => {
  __permission.now = __permission.afterAsk;
  return __permission.afterAsk;
});
export const launchCameraAsync = jest.fn(async () => __picker.next);
export const launchImageLibraryAsync = jest.fn(async () => __picker.next);
