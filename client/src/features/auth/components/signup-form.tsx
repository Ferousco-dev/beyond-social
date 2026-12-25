"use client";

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { type Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { SetupProgress } from "@/features/onboarding/components/setup-parts";

import { signUpAction } from "../actions";
import { signupSchema, type SignupInput } from "../schemas";
import { AuthHeader } from "./auth-header";
import { FormStatus } from "./form-status";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";
import { TextField } from "./text-field";

/** Only what an account needs. Who they are and what they sell comes next, in setup. */
export function SignupForm(): ReactNode {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<SignupInput>({ resolver: standardSchemaResolver(signupSchema), defaultValues: { email: "", password: "" } });

  function onSubmit(values: SignupInput): void {
    setProblem(null);
    startTransition(async () => {
      try {
        const response = await signUpAction(values);
        if (response.status === "error") return setProblem(response.message);
        window.sessionStorage.setItem("bs:pending-email", values.email);
        router.push((response.redirectTo ?? "/onboarding") as Route);
      } catch {
        setProblem("We could not reach Beyond Social. Check your internet connection and try again.");
      }
    });
  }

  return (
    <>
      <SetupProgress at={1} />
      <AuthHeader title="Create your account" subtitle="Then add yourself and your property." />
      <form method="post" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="flex flex-col gap-4">
        {problem ? <FormStatus status="error" message={problem} /> : null}
        <TextField id="email" label="Email" type="email" autoComplete="email" autoFocus placeholder="you@business.com" error={errors.email?.message} {...register("email")} />
        <PasswordField id="password" label="Password" autoComplete="new-password" placeholder="At least 8 characters" showStrength value={watch("password")} error={errors.password?.message} {...register("password")} />
        <SubmitButton pending={pending} size="lg" className="mt-1 w-full">
          Create account
        </SubmitButton>
        <p className="bs-auth-legal">
          By signing up, you agree to our <Link href="/terms" target="_blank">Terms and Conditions</Link> and{" "}
          <Link href="/privacy" target="_blank">Privacy Policy</Link>.
        </p>
      </form>
    </>
  );
}
