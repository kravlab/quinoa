// The way from a Worker to the page that started it.
import type { Reply } from "./dictionary-protocol.ts";

/** Sends one message to the page. */
export const toPage = (reply: Reply): void => postMessage(reply);
