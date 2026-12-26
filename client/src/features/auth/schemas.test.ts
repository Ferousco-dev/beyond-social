import assert from "node:assert/strict";
import { test } from "node:test";

import { forgotPasswordSchema, loginSchema, otpSchema, resetPasswordSchema, signupSchema } from "./schemas.ts";

const valid = { name: "Alvin Tan", phone: "+65 8123 4567", email: "a@b.co", password: "Abcdef12" };

function issues(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return result.error?.issues.map((i) => `${i.path.join(".")}: ${i.message}`) ?? [];
}

test("an account needs only a name, an email, a number and a password", () => {
  assert.deepEqual(Object.keys(signupSchema.shape).sort(), ["email", "name", "password", "phone"]);
  assert.equal(signupSchema.safeParse(valid).success, true);
  assert.ok(issues(signupSchema.safeParse({ ...valid, name: " " })).includes("name: Type your name"));
  assert.ok(issues(signupSchema.safeParse({ ...valid, phone: "12" })).includes("phone: Enter a valid phone number"));
  assert.deepEqual(issues(signupSchema.safeParse({ ...valid, email: "" })).slice(0, 1), ["email: Email is required"]);
  assert.ok(issues(signupSchema.safeParse({ ...valid, email: "nope" })).includes("email: Enter a valid email address"));
  assert.ok(issues(signupSchema.safeParse({ ...valid, password: "abc" })).includes("password: Use at least 8 characters"));
  assert.ok(issues(signupSchema.safeParse({ ...valid, password: "abcdefgh1" })).includes("password: Add an uppercase letter"));
});

test("login, forgot password, reset password and code checks", () => {
  assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "x", rememberMe: true }).success, true);
  assert.deepEqual(issues(loginSchema.safeParse({ email: "a@b.co", password: "", rememberMe: true })), ["password: Password is required"]);
  assert.equal(forgotPasswordSchema.safeParse({ email: "a@b.co" }).success, true);
  assert.ok(issues(resetPasswordSchema.safeParse({ password: "Abcdef12", confirmPassword: "Zbcdef12" })).includes("confirmPassword: Passwords do not match"));
  assert.equal(otpSchema.safeParse({ code: "123456" }).success, true);
  assert.deepEqual(issues(otpSchema.safeParse({ code: "12345" })), ["code: Enter the 6-digit code"]);
  assert.ok(issues(otpSchema.safeParse({ code: "12345a" })).includes("code: Digits only"));
});
