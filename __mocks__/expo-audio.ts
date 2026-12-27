/**
 * Jest stand-in for expo-audio (used automatically: it sits next to node_modules). One fake recorder shared by every
 * `useAudioRecorder` call; tests read `__recorder` (calls, the file it made) and set `__permission` to the answers the
 * system would give. Nothing records; no timers are started here.
 */
type Answer = { granted: boolean; canAskAgain: boolean; status: string };
export const __permission: { now: Answer; afterAsk: Answer } = {
  now: { granted: false, canAskAgain: true, status: "undetermined" },
  afterAsk: { granted: true, canAskAgain: true, status: "granted" },
};
export const __recorder = {
  uri: null as string | null,
  isRecording: false,
  calls: [] as string[],
  failPrepare: false,
  prepareToRecordAsync: jest.fn(async () => {
    __recorder.calls.push("prepare");
    if (__recorder.failPrepare) throw new Error("no microphone");
    __recorder.uri = "file:///cache/Audio/note-1.m4a";
  }),
  record: jest.fn(() => {
    __recorder.calls.push("record");
    __recorder.isRecording = true;
  }),
  stop: jest.fn(async () => {
    __recorder.calls.push("stop");
    __recorder.isRecording = false;
  }),
};
export function __resetAudio() {
  __permission.now = { granted: false, canAskAgain: true, status: "undetermined" };
  __permission.afterAsk = { granted: true, canAskAgain: true, status: "granted" };
  __recorder.uri = null;
  __recorder.isRecording = false;
  __recorder.calls.length = 0;
  __recorder.failPrepare = false;
}
export const useAudioRecorder = jest.fn(() => __recorder);
export const getRecordingPermissionsAsync = jest.fn(async () => __permission.now);
export const requestRecordingPermissionsAsync = jest.fn(async () => {
  __permission.now = __permission.afterAsk;
  return __permission.afterAsk;
});
export const setAudioModeAsync = jest.fn(async () => undefined);
