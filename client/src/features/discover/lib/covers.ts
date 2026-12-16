/** Same rule as the server's discovery.CoverObject: a known platform and a plain id. */
export function isCoverAddress(platform: string, id: string): boolean {
  return (platform === "tiktok" || platform === "instagram") && /^[A-Za-z0-9_-]{1,64}$/u.test(id);
}
