"use client";

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { type Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { signUpAction } from "../actions";
import { signupSchema, type SignupInput } from "../schemas";
import { AuthHeader } from "./auth-header";
import { FormStatus } from "./form-status";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";
import { TextField } from "./text-field";

/** Only what an account needs. Their face, voice and property are asked for when they make a video. */
export function SignupForm(): ReactNode {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<SignupInput>({ resolver: standardSchemaResolver(signupSchema), defaultValues: { name: "", email: "", phone: "", password: "" } });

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
      <AuthHeader title="Create your account" />
      <form method="post" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="flex flex-col gap-4">
        {problem ? <FormStatus status="error" message={problem} /> : null}
        <TextField id="name" label="Name" autoComplete="name" autoFocus maxLength={40} placeholder="Alvin Tan" error={errors.name?.message} {...register("name")} />
        <TextField id="email" label="Email" type="email" autoComplete="email" placeholder="you@business.com" error={errors.email?.message} {...register("email")} />
        <TextField id="phone" label="Phone" type="tel" autoComplete="tel" maxLength={20} placeholder="+65 8123 4567" error={errors.phone?.message} {...register("phone")} />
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
