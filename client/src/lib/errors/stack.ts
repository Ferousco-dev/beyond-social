/** The top of a stack, which names the code that crashed, so a report can be traced. */
export function firstFrames(stack: string | undefined): string {
  if (!stack) return "";
  const frames = stack.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("at ") || line.includes("@"));
  return frames.length ? ` | ${frames.slice(0, 4).join(" | ")}` : "";
}
