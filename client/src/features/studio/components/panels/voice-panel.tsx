"use client";

import { AssetsPanel } from "./assets-panel";
import { MakeVoiceover } from "./make-voiceover";

/** Voiceovers and sounds: make one from words, or upload a recording. */
export function VoicePanel() {
  return (
    <div>
      <div className="border-b border-hairline p-3">
        <MakeVoiceover />
      </div>
      <AssetsPanel kind="audio" />
    </div>
  );
}
