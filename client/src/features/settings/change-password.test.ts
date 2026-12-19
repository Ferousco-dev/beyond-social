import assert from "node:assert/strict";
import { test } from "node:test";

import { changePassword, type PasswordAuth } from "./change-password.ts";

function fakeAuth(updateError: { code?: string } | null = null, signOutError: unknown = null) {
  const calls: string[] = [];
  const auth: PasswordAuth = {
    updateUser: async () => {
      calls.push("update");
      return { error: updateError };
    },
    signOut: async (options) => {
      calls.push(`signOut:${options.scope}`);
      return { error: signOutError };
    },
  };
  return { auth, calls };
}

test("a new password signs every other device out at once", async () => {
  const { auth, calls } = fakeAuth();
  assert.deepEqual(await changePassword(auth, "new-pass-123"), { ok: true, othersSignedOut: true });
  assert.deepEqual(calls, ["update", "signOut:others"]);
});

test("a refused password signs nobody out", async () => {
  const { auth, calls } = fakeAuth({ code: "weak_password" });
  assert.deepEqual(await changePassword(auth, "x"), { ok: false, code: "weak_password" });
  assert.deepEqual(calls, ["update"]);
});

test("the person is told when other devices could not be signed out", async () => {
  const { auth } = fakeAuth(null, new Error("offline"));
  assert.deepEqual(await changePassword(auth, "new-pass-123"), { ok: true, othersSignedOut: false });
});
