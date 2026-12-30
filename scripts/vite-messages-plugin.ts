// Puts the texts of a message catalog into the static markup of index.html,
// which no script of the app may be able to fill (ERR-13, UI-7).
import type { Plugin } from "vite";

/** The catalog arrives from outside: scripts import no application code. */
export interface MessagesPluginOptions {
  lookup: (key: string) => string | undefined;
}

/** The characters that would otherwise be read as markup. */
const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Makes `text` safe in element content and in a quoted attribute. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);
}

/** The message of `key`; `page` tells the author where a wrong key stands. */
function message(
  lookup: MessagesPluginOptions["lookup"],
  key: string,
  page: string,
): string {
  // Not only undefined: a lookup into a plain object answers `constructor`.
  const text: unknown = lookup(key);
  if (typeof text !== "string") {
    throw new Error(`${page}: unknown message key "${key}"`);
  }
  return text;
}

/** Replaces each `{{key}}` of the HTML by the message of that key. */
export function messagesPlugin({ lookup }: MessagesPluginOptions): Plugin {
  return {
    name: "quinoa:messages",
    transformIndexHtml: {
      // Before Vite reads the page, so that it only ever sees the texts.
      order: "pre",
      // A replacer function keeps a `$` of a message from meaning anything.
      handler: (html, { path }) =>
        html.replace(/\{\{([^{}]*)\}\}/g, (_token, key: string) =>
          escapeHtml(message(lookup, key, path)),
        ),
    },
  };
}
