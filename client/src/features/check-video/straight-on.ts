/**
 * Make video goes straight to the script. A video to copy is only ever the
 * one added in the box, so leaving it out there means there is none.
 */
export function straightOn<A extends { readonly reference?: R | null }, R>(ask: A): A & { readonly reference: R | null } {
  return { ...ask, reference: ask.reference ?? null };
}
