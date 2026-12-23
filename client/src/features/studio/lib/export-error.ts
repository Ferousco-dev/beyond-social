/** A problem our export code found and described for people, so its message can be shown as it is. */
export class ExportError extends Error {
  override name = "ExportError";
}

/** What to show when an export fails: our own message, never a browser's or a library's. */
export function exportFailureMessage(error: unknown): string {
  if (error instanceof ExportError) return error.message;
  if (error instanceof TypeError) return "A file could not be fetched for the export. Check your connection and try again.";
  return "The export did not finish. Try again.";
}
