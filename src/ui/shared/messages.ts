// The message catalog: every UI string comes from here by key, never from
// markup (UI-7). The build also imports this module in Node to write static
// text into index.html, so it imports nothing and keeps to erasable syntax.

/** English texts by key. */
const messages = {
  "app.name": "Quinoa",
  // The static page shown instead of the app (ERR-13).
  "unsupported.title": "Browser not supported",
  "unsupported.reason": "This browser lacks features that Quinoa needs.",
  "unsupported.browsers-lead": "Use one of these browsers:",
  "unsupported.chrome": "Google Chrome on Linux desktop and Android",
  "unsupported.edge": "Microsoft Edge on Linux desktop and Android",
};

/** A key of the catalog; a mistyped one fails the type check. */
export type MessageKey = keyof typeof messages;

/** Looks a text up, so that no caller holds the catalog itself. */
export function t(key: MessageKey): string {
  return messages[key];
}
