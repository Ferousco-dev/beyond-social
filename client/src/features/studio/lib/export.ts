import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  canEncodeVideo,
  Input,
  type InputAudioTrack,
  Mp4OutputFormat,
  Output,
  UrlSource,
} from "mediabunny";

import { loadCaptionFonts } from "./caption-fonts";
import { endOf, projectDuration, speedOf } from "../core/find.ts";
import { boosts, type Heard, levelOf, listen, nothingHeard, softLimit, speakers } from "../core/loudness.ts";
import { hasRoom, roomLine, roomTone } from "../core/room-tone.ts";
import { encodeWav, SPEECH_RATE, withoutMusic } from "../core/speech.ts";
import { type Item, type Project } from "../core/types.ts";
import { levelLine } from "../core/voices.ts";
import { drawFrame, type VideoFrame } from "./compose";
import { exportBitrate } from "./export-bitrate.ts";
import { resolveSrc } from "./media-ref";
import { ExportError } from "./export-error.ts";

const AUDIO_BITRATE = 128_000;
const SAMPLE_RATE = 48_000;

type Media = Extract<Item, { kind: "video" | "audio" }>;
type Sink = { readonly sink: CanvasSink; readonly input: Input };

export class ExportCancelled extends Error {}

export interface ExportOptions {
  readonly urls: Readonly<Record<string, string>>;
  readonly onProgress: (fraction: number) => void;
  readonly signal: AbortSignal;
}

export interface ExportResult {
  readonly blob: Blob;
  /** Things the person should know about, such as a clip whose sound could not be included. */
  readonly warnings: readonly string[];
}

const mediaOf = (project: Project, kind: Media["kind"]): Media[] =>
  project.tracks.flatMap((t) => t.items.filter((i): i is Media => i.kind === kind));

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A picture could not be loaded."));
    image.src = url;
  });
}

/** How much of the timeline is mixed at once, so memory stays flat however long the video is. */
const WINDOW_SECONDS = 10;
/** A file the streaming reader cannot handle is decoded whole only if it is smaller than this. */
const WHOLE_FILE_LIMIT_BYTES = 150 * 1024 * 1024;

/** One sound in the project, ready to be read a piece at a time. */
interface Voice {
  readonly item: Media;
  readonly name: string;
  /** Reads just the part of the file that is asked for. Null when the whole file had to be decoded. */
  readonly sink: AudioBufferSink | null;
  readonly decoded: AudioBuffer | null;
}

/** What finishes the sound of an export: each voice brought to one level, and a quiet room under them. */
interface Finish {
  readonly boosts: ReadonlyMap<string, number>;
  readonly room: Float32Array | null;
}

const unfinished: Finish = { boosts: new Map(), room: null };

const nameOf = (project: Project, item: Media): string =>
  project.assets?.find((asset) => asset.src === item.src)?.name ?? (item.kind === "audio" ? "A sound" : "A video");

/** Decodes a whole file, for the rare codec the streaming reader cannot handle. Refuses very large files. */
async function decodeWhole(url: string): Promise<AudioBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new ExportError("The file could not be fetched.");
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > WHOLE_FILE_LIMIT_BYTES) throw new ExportError("The file is too large to decode.");
  return new OfflineAudioContext(2, 1, SAMPLE_RATE).decodeAudioData(await response.arrayBuffer());
}

/**
 * Opens every sound in the project. Videos that simply have no sound are
 * skipped quietly; a sound that is there but cannot be read is reported
 * through `warn`, so an export never goes silent without saying so.
 */
async function prepareVoices(
  project: Project,
  urls: ExportOptions["urls"],
  videoInputs: ReadonlyMap<string, Input>,
  opened: Input[],
  warn: (message: string) => void,
): Promise<Voice[]> {
  const voices: Voice[] = [];
  for (const item of [...mediaOf(project, "audio"), ...mediaOf(project, "video")]) {
    const url = resolveSrc(item.src, urls);
    if (!url || item.volume === 0) continue;
    const name = nameOf(project, item);
    try {
      let input = videoInputs.get(item.id);
      if (!input) {
        input = new Input({ source: new UrlSource(url), formats: ALL_FORMATS });
        opened.push(input);
      }
      const track: InputAudioTrack | null = await input.getPrimaryAudioTrack();
      if (!track) {
        if (item.kind === "audio") warn(`${name} has no sound to include.`);
        continue;
      }
      if (await track.canDecode()) {
        voices.push({ item, name, sink: new AudioBufferSink(track), decoded: null });
        continue;
      }
      voices.push({ item, name, sink: null, decoded: await decodeWhole(url) });
    } catch {
      warn(`${name}: its sound could not be read, so it is missing from the export.`);
    }
  }
  return voices;
}

/**
 * Listens to every voice once before the mix, so each can be brought to the
 * same level. A voice that cannot be read is left at its own level; the mix
 * reports it when it fails there too.
 */
async function measureVoices(project: Project, voices: readonly Voice[]): Promise<ReadonlyMap<string, number>> {
  const wanted = new Set(speakers(project).map((item) => item.id));
  const levels = new Map<string, number | null>();
  for (const { item, sink, decoded } of voices) {
    if (!wanted.has(item.id)) continue;
    const from = item.trimIn;
    const to = item.trimIn + item.duration * speedOf(item);
    try {
      if (sink) {
        let heard: Heard | null = null;
        for await (const piece of sink.buffers(from, to)) heard = listen(heard ?? nothingHeard(piece.buffer.sampleRate), piece.buffer.getChannelData(0));
        levels.set(item.id, heard ? levelOf(heard) : null);
      } else if (decoded) {
        const rate = decoded.sampleRate;
        levels.set(item.id, levelOf(listen(nothingHeard(rate), decoded.getChannelData(0).subarray(Math.round(from * rate), Math.round(to * rate)))));
      }
    } catch {
      levels.set(item.id, null);
    }
  }
  return boosts(project, levels);
}

/** Mixes one stretch of the timeline into stereo, reading only the pieces of each file that fall inside it. */
async function mixWindow(
  project: Project,
  voices: readonly Voice[],
  from: number,
  to: number,
  warn: (message: string) => void,
  finish: Finish = unfinished,
  rate = SAMPLE_RATE,
  channels = 2,
): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(channels, Math.max(1, Math.round((to - from) * rate)), rate);
  if (finish.room) {
    const buffer = context.createBuffer(1, finish.room.length, rate);
    buffer.getChannelData(0).set(finish.room);
    const room = context.createBufferSource();
    room.buffer = buffer;
    room.loop = true;
    const gain = context.createGain();
    const [first, ...rest] = roomLine(project, from, to);
    if (first) gain.gain.setValueAtTime(first.level, 0);
    for (const point of rest) gain.gain.linearRampToValueAtTime(point.level, point.at - from);
    room.connect(gain).connect(context.destination);
    room.start(0, from % buffer.duration);
  }
  for (const { item, name, sink, decoded } of voices) {
    const speed = speedOf(item);
    const lo = Math.max(from, item.start);
    const hi = Math.min(to, endOf(item));
    if (hi <= lo) continue;
    const sourceFrom = item.trimIn + (lo - item.start) * speed;
    const sourceTo = item.trimIn + (hi - item.start) * speed;
    const gain = context.createGain();
    const boost = finish.boosts.get(item.id) ?? 1;
    const [first, ...rest] = levelLine(project, item, lo, hi);
    if (first) gain.gain.setValueAtTime(boost * first.level, first.at - from);
    for (const point of rest) gain.gain.linearRampToValueAtTime(boost * point.level, point.at - from);
    gain.connect(context.destination);
    const place = (buffer: AudioBuffer, bufferStart: number): void => {
      const begin = Math.max(bufferStart, sourceFrom);
      const length = Math.min(bufferStart + buffer.duration, sourceTo) - begin;
      if (length <= 0) return;
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = speed;
      node.connect(gain);
      node.start(Math.max(0, item.start + (begin - item.trimIn) / speed - from), begin - bufferStart, length);
    };
    try {
      if (sink) for await (const piece of sink.buffers(sourceFrom, sourceTo)) place(piece.buffer, piece.timestamp);
      else if (decoded) place(decoded, 0);
    } catch {
      warn(`${name}: part of its sound could not be read, so it is missing from the export.`);
    }
  }
  const mixed = await context.startRendering();
  if (finish !== unfinished) for (let channel = 0; channel < mixed.numberOfChannels; channel += 1) softLimit(mixed.getChannelData(channel));
  return mixed;
}

/**
 * Mixes the timeline's sound, music left out, into one 16 kHz mono WAV file,
 * so the captions listen to the whole video at once. Null when nothing has sound.
 */
export async function mixSpeech(project: Project, urls: ExportOptions["urls"]): Promise<{ readonly wav: Blob | null; readonly warnings: readonly string[] }> {
  const opened: Input[] = [];
  const warnings: string[] = [];
  const warn = (message: string): void => {
    if (!warnings.includes(message)) warnings.push(message);
  };
  try {
    const heard = withoutMusic(project);
    const voices = await prepareVoices(heard, urls, new Map(), opened, warn);
    if (voices.length === 0) return { wav: null, warnings };
    const mixed = await mixWindow(heard, voices, 0, projectDuration(project), warn, unfinished, SPEECH_RATE, 1);
    return { wav: new Blob([encodeWav(mixed.getChannelData(0))], { type: "audio/wav" }), warnings };
  } finally {
    for (const input of opened) input.dispose();
  }
}

/** Renders the project to an MP4 in the browser: each frame is drawn on a canvas and encoded as it goes. */
export async function exportProject(project: Project, { urls, onProgress, signal }: ExportOptions): Promise<ExportResult> {
  const seconds = projectDuration(project);
  if (seconds <= 0) throw new ExportError("There is nothing on the timeline to export.");
  if (!(await canEncodeVideo("avc", { width: project.width, height: project.height }))) {
    throw new ExportError("This browser cannot encode video. Use a recent version of Chrome or Edge.");
  }
  const cancelled = (): void => {
    if (signal.aborted) throw new ExportCancelled();
  };
  await loadCaptionFonts();

  const canvas = document.createElement("canvas");
  canvas.width = project.width;
  canvas.height = project.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ExportError("This browser cannot draw the video.");

  const sinks = new Map<string, Sink>();
  const images = new Map<string, HTMLImageElement>();
  const opened: Input[] = [];
  const warnings: string[] = [];
  const warn = (message: string): void => {
    if (!warnings.includes(message)) warnings.push(message);
  };
  try {
    for (const item of mediaOf(project, "video")) {
      const url = resolveSrc(item.src, urls);
      if (!url) throw new ExportError("A video is still loading. Try again in a moment.");
      const input = new Input({ source: new UrlSource(url), formats: ALL_FORMATS });
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new ExportError("A clip has no picture to export.");
      sinks.set(item.id, { input, sink: new CanvasSink(track, { width: project.width, height: project.height, fit: "contain" }) });
    }
    for (const track of project.tracks) {
      for (const item of track.items) {
        if (item.kind !== "image" || images.has(item.src)) continue;
        const url = resolveSrc(item.src, urls);
        if (url) images.set(item.src, await loadImage(url));
      }
    }
    cancelled();

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const bitrate = exportBitrate(seconds, AUDIO_BITRATE);
    if (!bitrate.fits) warn("This video is long, so the file may be over the 100 MB upload limit. Shorten it if posting fails.");
    const video = new CanvasSource(canvas, { codec: "avc", bitrate: bitrate.video });
    output.addVideoTrack(video, { frameRate: project.fps });
    const voices = await prepareVoices(project, urls, new Map([...sinks].map(([id, { input }]) => [id, input])), opened, warn);
    const audio = voices.length > 0 ? new AudioBufferSource({ codec: "aac", bitrate: AUDIO_BITRATE }) : null;
    if (audio) output.addAudioTrack(audio);
    await output.start();
    if (audio) {
      const finish: Finish = { boosts: await measureVoices(project, voices), room: hasRoom(project) ? roomTone(SAMPLE_RATE) : null };
      // Mixed and encoded a window at a time, so a long video never sits in memory whole.
      for (let from = 0; from < seconds; from += WINDOW_SECONDS) {
        cancelled();
        await audio.add(await mixWindow(project, voices, from, Math.min(seconds, from + WINDOW_SECONDS), warn, finish));
      }
      audio.close();
    }

    const frames = Math.ceil(seconds * project.fps);
    const clips = mediaOf(project, "video");
    for (let i = 0; i < frames; i += 1) {
      cancelled();
      const time = i / project.fps;
      const ready = new Map<string, VideoFrame>();
      for (const clip of clips) {
        if (time < clip.start || time >= endOf(clip)) continue;
        const wrapped = await sinks.get(clip.id)?.sink.getCanvas(clip.trimIn + (time - clip.start) * speedOf(clip));
        if (wrapped) ready.set(clip.id, { source: wrapped.canvas, width: project.width, height: project.height });
      }
      drawFrame(ctx, project, time, { video: (id) => ready.get(id), image: (src) => images.get(src) });
      await video.add(time, 1 / project.fps);
      onProgress((i + 1) / frames);
    }
    video.close();
    await output.finalize();
    if (!target.buffer) throw new ExportError("The export produced no file.");
    return { blob: new Blob([target.buffer], { type: "video/mp4" }), warnings };
  } finally {
    for (const { input } of sinks.values()) input.dispose();
    for (const input of opened) input.dispose();
  }
}
