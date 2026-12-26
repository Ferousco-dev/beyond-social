/** The code the API gives when the AI did not answer, and nothing was charged. */
const NO_ANSWER = "provider_unavailable";

/**
 * Asks once more when the AI did not answer the first time, which a second ask
 * usually fixes. Any other refusal is returned as it is.
 */
export async function secondTry<Result extends { readonly ok: boolean; readonly code?: string }>(ask: () => Promise<Result>): Promise<Result> {
  const first = await ask();
  return !first.ok && first.code === NO_ANSWER ? ask() : first;
}
