/**
 * A short, soft two-note chime made in the browser, so no sound file is
 * downloaded. Browsers stay silent until the person has used the page; that
 * is fine, the tick still shows.
 */
export function playChime(): void {
  try {
    const context = new AudioContext();
    const notes = [659.25, 987.77];
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * 0.14;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.12, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      tone.connect(volume).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.62);
    });
    window.setTimeout(() => void context.close(), 1_000);
  } catch {
    return;
  }
}
