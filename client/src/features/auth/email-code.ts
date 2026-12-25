export const EMAIL_CODE_EVENT = "bs:email-code";

/** `certain` means the server has just refused, so the box opens even on a page loaded before that. */
export type EmailCodeRequest = CustomEvent<{ readonly certain: boolean }>;

declare global {
  interface WindowEventMap {
    [EMAIL_CODE_EVENT]: EmailCodeRequest;
  }
}

/**
 * Asks for the emailed code before a video is made. Returns true when the box
 * opened, so the caller stops there; false when the email is already proven.
 */
export function askForEmailCode(certain = false): boolean {
  return !window.dispatchEvent(new CustomEvent(EMAIL_CODE_EVENT, { cancelable: true, detail: { certain } }));
}

export function needsEmailCode(code: string | undefined): boolean {
  return code === "email_unverified";
}
