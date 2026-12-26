/** The code the API gives when an account cannot pay for a step. */
const SHORT = "insufficient_credits";

/** Trying again cannot help someone with too few credits; they need a way to get more. */
export function outOfCredits(failure: { readonly code?: string } | null | undefined): boolean {
  return failure?.code === SHORT;
}
