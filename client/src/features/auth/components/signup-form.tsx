"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { ArrowRight } from "@/components/icons";

import { signUpAction, type AuthResult } from "../actions";
import { INDUSTRIES, INDUSTRY_MAX, OTHER_INDUSTRY, signupSchema, type SignupInput } from "../schemas";
import { AuthHeader } from "./auth-header";
import { FormStatus } from "./form-status";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";
import { TextField } from "./text-field";

interface Step {
  readonly title: string;
  readonly intro: string;
  readonly fields: readonly (keyof SignupInput)[];
}

const STEPS: readonly Step[] = [
  { title: "Let's get you started", intro: "Your name and the email you want to sign in with.", fields: ["fullName", "email"] },
  { title: "Tell us about your business", intro: "We use this to suggest video ideas that fit what you sell.", fields: ["industry", "industryOther", "businessName", "phone"] },
  { title: "Keep your account safe", intro: "Pick a password. You can change it any time in settings.", fields: ["password", "confirmPassword"] },
];

/**
 * Sign-up as a short onboarding: one small screen at a time, with a progress
 * bar on top. Continue checks only the fields on the current screen; the last
 * screen sends the whole form.
 */
export function SignupForm(): ReactNode {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<AuthResult | null>(null);
  const [index, setIndex] = useState(0);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    trigger,
    formState: { errors },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      businessName: "",
      industry: "",
      industryOther: "",
      password: "",
      confirmPassword: "",
      acceptedTerms: true,
    },
  });

  const step = STEPS[index] ?? STEPS[0];
  const last = index === STEPS.length - 1;
  const industry = watch("industry");

  async function next(): Promise<void> {
    if (!step) return;
    if (await trigger([...step.fields])) setIndex((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function onSubmit(values: SignupInput): void {
    setResult(null);
    startTransition(async () => {
      try {
        const response = await signUpAction(values);
        setResult(response);
        if (response.status === "success" && response.redirectTo) {
          window.sessionStorage.setItem("bs:pending-email", values.email);
          router.push(response.redirectTo as Route);
        }
      } catch {
        setResult({ status: "error", message: "We could not reach Beyond Social. Check your internet connection and try again." });
      }
    });
  }

  if (!step) return null;

  return (
    <>
      <div className="bs-onb-progress" aria-label={`Step ${index + 1} of ${STEPS.length}`} role="img">
        {STEPS.map((item, position) => (
          <span key={item.title} className={position <= index ? "on" : undefined} />
        ))}
      </div>
      <AuthHeader title={step.title} subtitle={step.intro} />

      <form
        method="post"
        noValidate
        onSubmit={(event) => {
          if (last) {
            void handleSubmit(onSubmit)(event);
            return;
          }
          event.preventDefault();
          void next();
        }}
        className="flex flex-col gap-4"
      >
        {result?.status === "error" ? <FormStatus status="error" message={result.message} /> : null}

        <div key={index} className="bs-onb-step flex flex-col gap-4">
          {index === 0 ? (
            <>
              <TextField id="fullName" label="Full name" autoComplete="name" autoFocus placeholder="Ada Obi" error={errors.fullName?.message} {...register("fullName")} />
              <TextField id="email" label="Email" type="email" autoComplete="email" placeholder="you@business.com" error={errors.email?.message} {...register("email")} />
            </>
          ) : null}

          {index === 1 ? (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-[13.5px] font-semibold text-[#19325f]">What kind of business?</legend>
                <div role="radiogroup" aria-label="Industry" className="bs-onb-tiles">
                  {INDUSTRIES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={industry === option}
                      className="bs-onb-tile"
                      onClick={() => setValue("industry", option, { shouldValidate: true })}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                {errors.industry ? <p className="text-xs text-destructive">{errors.industry.message}</p> : null}
              </fieldset>
              {industry === OTHER_INDUSTRY ? (
                <TextField id="industryOther" label="Your industry" maxLength={INDUSTRY_MAX} placeholder="Pet grooming" error={errors.industryOther?.message} {...register("industryOther")} />
              ) : null}
              <TextField id="businessName" label="Business name (optional)" autoComplete="organization" placeholder="Glow Lab" error={errors.businessName?.message} {...register("businessName")} />
              <TextField id="phone" label="Phone number (optional)" type="tel" autoComplete="tel" placeholder="+65 8123 4567" error={errors.phone?.message} {...register("phone")} />
            </>
          ) : null}

          {last ? (
            <>
              <PasswordField id="password" label="Password" autoComplete="new-password" autoFocus placeholder="At least 8 characters" showStrength value={watch("password")} error={errors.password?.message} {...register("password")} />
              <PasswordField id="confirmPassword" label="Confirm password" autoComplete="new-password" placeholder="Type it again" value={watch("confirmPassword")} error={errors.confirmPassword?.message} {...register("confirmPassword")} />
            </>
          ) : null}
        </div>

        <SubmitButton pending={pending} size="lg" className="mt-1 w-full">
          {last ? "Create account" : "Continue"}
          {last ? null : <ArrowRight className="size-4" />}
        </SubmitButton>
        {last ? (
          <p className="bs-auth-legal">
            By signing up, you agree to our <Link href="/terms" target="_blank">Terms and Conditions</Link> and{" "}
            <Link href="/privacy" target="_blank">Privacy Policy</Link>.
          </p>
        ) : null}
        {index > 0 ? (
          <button type="button" className="bs-onb-back" onClick={() => setIndex((current) => current - 1)}>
            Back
          </button>
        ) : null}
      </form>
    </>
  );
}
