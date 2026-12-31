/**
 * The language that a file tells for an Audio track, in the canonical form of
 * BCP 47: "ger" and "deu" both become "de", so that a language is found again
 * in a file of another container. Null when none is told, for "und", which
 * stands for an unknown language, and for what is no language at all.
 */
export function canonicalLanguage(told: string | null): string | null {
  try {
    const [canonical = "und"] = Intl.getCanonicalLocales(told ?? "und");
    return /^und(-|$)/.test(canonical) ? null : canonical;
  } catch {
    // It throws for what does not have the form of a language.
    return null;
  }
}
