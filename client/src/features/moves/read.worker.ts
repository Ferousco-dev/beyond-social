import { HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { ALL_FORMATS, CanvasSink, Input, UrlSource } from "mediabunny";

import { isPerson, MAX_READ_SECONDS, reading, READINGS, steady, type Track } from "./track";

/** Wide enough to find fingers, small enough to be quick on a phone. */
const READ_WIDTH = 480;
const MODELS = "/models/moves-1";

interface Port {
  onmessage: ((event: MessageEvent<string>) => void) | null;
  postMessage: (track: Track | null) => void;
}

async function read(url: string): Promise<Track | null> {
  const input = new Input({ source: new UrlSource(url), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return null;
  const root = self.location.origin;
  const files = {
    wasmLoaderPath: new URL("@mediapipe/tasks-vision/vision_wasm_internal.js", import.meta.url).href,
    wasmBinaryPath: new URL("@mediapipe/tasks-vision/vision_wasm_internal.wasm", import.meta.url).href,
  };
  /** One after the other: each takes the loader the page just fetched, so two at once leave one with none. */
  const bodies = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${root}${MODELS}/pose_landmarker_lite.task` }, runningMode: "VIDEO", numPoses: 1 });
  const hands = await HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${root}${MODELS}/hand_landmarker.task` }, runningMode: "VIDEO", numHands: 2 });
  const seconds = Math.min(await track.computeDuration(), MAX_READ_SECONDS);
  const times = Array.from({ length: Math.floor(seconds * READINGS) }, (_, index) => index / READINGS);
  const sink = new CanvasSink(track, { width: Math.min(READ_WIDTH, track.displayWidth), poolSize: 2 });
  const frames: number[][] = [];
  for await (const picture of sink.canvasesAtTimestamps(times)) {
    const at = Math.round((frames.length * 1000) / READINGS);
    if (!picture) {
      frames.push([]);
      continue;
    }
    const canvas = picture.canvas as OffscreenCanvas;
    const body = bodies.detectForVideo(canvas, at).landmarks[0];
    frames.push(reading(body, isPerson(body) ? hands.detectForVideo(canvas, at).landmarks : []));
  }
  bodies.close();
  hands.close();
  return { width: track.displayWidth, height: track.displayHeight, fps: READINGS, frames: steady(frames) };
}

const port = self as unknown as Port;
port.onmessage = (event) => {
  read(event.data).then(
    (track) => port.postMessage(track),
    () => port.postMessage(null),
  );
};
