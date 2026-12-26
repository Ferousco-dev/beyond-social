export interface Piece {
  readonly text: string;
  /** The person wrote this, so it can be changed on the line. */
  readonly own: boolean;
}

const spoken = (words: string): string => words.trim().replace(/\s+/gu, " ").replace(/^"+|"+$/gu, "").replaceAll('"', "'");

/** The prompt cut where the person's own words sit in it. Joined back together it is the prompt, unchanged. */
export function piecesOfPrompt(prompt: string, own: readonly string[]): Piece[] {
  let pieces: Piece[] = [{ text: prompt, own: false }];
  for (const words of own.map((text) => text.trim()).filter((text) => text !== "")) {
    const at = pieces.findIndex((piece) => !piece.own && (piece.text.includes(words) || piece.text.includes(spoken(words))));
    const piece = pieces[at];
    if (!piece) continue;
    const found = piece.text.includes(words) ? words : spoken(words);
    if (found === "") continue;
    const start = piece.text.indexOf(found);
    const cut: Piece[] = [
      { text: piece.text.slice(0, start), own: false },
      { text: found, own: true },
      { text: piece.text.slice(start + found.length), own: false },
    ];
    pieces = [...pieces.slice(0, at), ...cut.filter((each) => each.text !== ""), ...pieces.slice(at + 1)];
  }
  return pieces;
}
