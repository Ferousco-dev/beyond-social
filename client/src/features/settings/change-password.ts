/** The two sign-in calls a password change needs, so the order can be tested without Supabase. */
export type PasswordAuth = {
  updateUser(attrs: { password: string }): Promise<{ error: { code?: string } | null }>;
  signOut(options: { scope: "others" }): Promise<{ error: unknown }>;
};

export type PasswordChange = { ok: true; othersSignedOut: boolean } | { ok: false; code: string | undefined };

/**
 * Sets the new password, then ends every other session at once, so a device
 * that knew the old password loses access now rather than when its session
 * would have expired.
 */
export async function changePassword(auth: PasswordAuth, password: string): Promise<PasswordChange> {
  const { error } = await auth.updateUser({ password });
  if (error) return { ok: false, code: error.code };
  const signedOut = await auth.signOut({ scope: "others" });
  return { ok: true, othersSignedOut: !signedOut.error };
}
