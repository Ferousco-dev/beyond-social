/**
 * What to do with edits kept on this device when the project opens.
 * - restore: nobody saved since, so they come back on their own.
 * - offer: someone saved since (another tab, another device). Neither copy is
 *   thrown away; the person chooses.
 * - clear: the copy says nothing new.
 */
export type BackupChoice = "restore" | "offer" | "clear";

export function backupChoice(backupVersion: number, serverVersion: number, backupDocument: string, serverDocument: string): BackupChoice {
  if (backupDocument === serverDocument) return "clear";
  return backupVersion === serverVersion ? "restore" : "offer";
}
