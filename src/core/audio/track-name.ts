/**
 * The name of a track as Quinoa shows it: without spaces around it. Null when
 * the file has none or nothing is left of it.
 */
export const trackName = (told: string | null): string | null =>
  told?.trim() || null;
