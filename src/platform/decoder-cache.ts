// The name of the cache that holds the decoder of old video formats (ADR 0005).
// The app fills it and the service worker answers from it, so the config of the
// build reads it too: this module must stay free of anything only Vite resolves.

/** A cache of its own, apart from the precache of the app. */
export const DECODER_CACHE = "quinoa: decoder";
