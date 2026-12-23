import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const form = readFileSync(new URL("./components/otp-form.tsx", import.meta.url), "utf8");
const actions = readFileSync(new URL("./actions.ts", import.meta.url), "utf8");

test("Resend code really sends a new code, not just a new countdown", () => {
  assert.match(form, /resendCodeAction\(/u, "the Resend code button must call resendCodeAction");
  assert.match(actions, /auth\.resend\(/u, "resendCodeAction must ask Supabase to send the code again");
});
