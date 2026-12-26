import { parallel } from "./client";

/** The editor's server calls, each run on its own instead of in the server-action line. */
export const saveProject = parallel("saveProject");
export const saveProjectPoster = parallel("saveProjectPoster");
export const readBalance = parallel("readBalance");
export const readPrices = parallel("readPrices");
export const resolveMediaUrls = parallel("resolveMediaUrls");
export const sceneStatus = parallel("sceneStatus");
export const musicStatus = parallel("musicStatus");
export const voiceStatus = parallel("voiceStatus");
export const adoptVoice = parallel("adoptVoice");
export const longVideoStatus = parallel("longVideoStatus");
export const adoptVideo = parallel("adoptVideo");
export const adoptMusicTrack = parallel("adoptMusicTrack");
export const askAssistant = parallel("askAssistant");
export const watchClip = parallel("watchClip");
export const transcribeVideo = parallel("transcribeVideo");
export const previewScene = parallel("previewScene");
export const quoteScene = parallel("quoteScene");
export const findMoves = parallel("findMoves");
export const keepMoves = parallel("keepMoves");
export const createLibraryAsset = parallel("createLibraryAsset");
