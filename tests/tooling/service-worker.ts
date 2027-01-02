// Runs a built service worker in a stand-in for its global scope, so that a test
// sees what it answers and when it takes over, not how it is written.
import { runInNewContext } from "node:vm";

/** The origin the worker believes to serve. */
const ORIGIN = "https://app.example.com";

/** A service worker that has been started, and what it did so far. */
export interface RunningWorker {
  /** Fires the event that hands the open pages to a new worker. */
  activate: () => void;
  /** Sends a message of a page. */
  post: (data: unknown) => void;
  /**
   * Whether the worker answers a request for `url`, a path or a whole URL,
   * itself instead of leaving it to the network.
   */
  answers: (url: string, mode?: string) => boolean;
  /** How often it has called skipWaiting. */
  skips: () => number;
  /** How often it has claimed the open pages. */
  claims: () => number;
  /**
   * What it answers a request for `url` with, once all it does about it is done:
   * "network", or "cache" and the name of that cache.
   */
  answerTo: (url: string) => Promise<string>;
  /** The URL of every response it has put into a cache. */
  stored: () => string[];
}

/**
 * Starts `code` with caches that hold everything, but those named in `empty`, and
 * a network that answers every request.
 */
export function runServiceWorker(
  code: string,
  { empty = [] }: { empty?: string[] } = {},
): RunningWorker {
  const listeners: { type: string; listen: (event: object) => void }[] = [];
  let skips = 0;
  let claims = 0;
  const stored: string[] = [];
  /** Finds a response for every request, except in an empty cache. */
  const match = async (_request: unknown, options?: { cacheName?: string }) => {
    const name = options?.cacheName ?? "";
    return empty.includes(name) ? undefined : new Response(`cache ${name}`);
  };
  const cache = {
    match,
    keys: async () => [],
    put: async (request: { url: string }) => {
      stored.push(request.url);
    },
    delete: async () => true,
  };
  const scope: Record<string, unknown> = {
    // Workbox asks whether an event is one of a fetch; none made here is.
    FetchEvent: class {},
    // Workbox puts a response into a cache in a task of its own.
    setTimeout,
    URL,
    Request,
    Response,
    Headers,
    location: new URL("/sw.js", ORIGIN),
    registration: { scope: `${ORIGIN}/` },
    addEventListener: (type: string, listen: (event: object) => void) => {
      listeners.push({ type, listen });
    },
    skipWaiting: async () => {
      skips += 1;
    },
    clients: {
      claim: async () => {
        claims += 1;
      },
    },
    caches: {
      match,
      open: async () => cache,
      keys: async () => [],
      delete: async () => true,
    },
    fetch: async () => new Response("network"),
  };
  scope["self"] = scope;
  runInNewContext(code, scope);

  /** Calls every listener of `type` with `event`. */
  const dispatch = (type: string, event: object) => {
    for (const listener of listeners) {
      if (listener.type === type) listener.listen(event);
    }
  };
  /** Takes the promise of an event, whose outcome no test reads. */
  const settle = (work: Promise<unknown>) => void work.catch(() => {});

  /** Fires the fetch event; gives the promised response, if it answers. */
  const request = (
    url: string,
    mode: string,
    waitUntil: (work: Promise<unknown>) => void,
  ) => {
    let answer: Promise<Response> | undefined;
    // A plain object, since no Request can be made in mode "navigate".
    const asked = {
      url: new URL(url, ORIGIN).href,
      method: "GET",
      mode,
      clone: () => asked,
    };
    dispatch("fetch", {
      request: asked,
      waitUntil,
      respondWith: (response: Promise<Response>) => {
        answer = response;
        settle(response);
      },
    });
    return answer;
  };

  return {
    activate: () => dispatch("activate", { waitUntil: settle }),
    post: (data) => dispatch("message", { data, waitUntil: settle }),
    answers: (url, mode = "no-cors") =>
      request(url, mode, settle) !== undefined,
    answerTo: async (url) => {
      const work: Promise<unknown>[] = [];
      const response = request(url, "cors", (more) => void work.push(more));
      if (!response) return "network";
      const body = await (await response).text();
      await Promise.all(work);
      return body;
    },
    stored: () => stored,
    skips: () => skips,
    claims: () => claims,
  };
}
