// The time limit of a run and the end of everything that it started (QA-19).

/** Ends one thing that the work has started. */
type End = () => Promise<unknown>;

/** How the work tells what is to be ended after it. */
export type OnEnd = (end: End) => void;

/** How long the end of one thing may take: a device may never answer. */
const END_LIMIT_MS = 30_000;

/** Settles as `promise` does, but rejects with `message` after `limitMs`. */
async function within<T>(
  limitMs: number,
  message: string,
  promise: Promise<T>,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), limitMs);
  });
  try {
    return await Promise.race([promise, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** Calls `end`. That it fails is only logged: it changes no result. */
async function endOne(end: End): Promise<void> {
  try {
    const message = `no answer within ${END_LIMIT_MS / 1000} s`;
    await within(END_LIMIT_MS, message, end());
  } catch (cause) {
    console.error(`Not closed: ${(cause as Error).message}`);
  }
}

/**
 * Runs `work`, and ends what it gave to `onEnd`, the last one first, also when the
 * work fails or takes longer than `limitMs`, which is a failure too. What the work
 * starts after that is ended at once.
 */
export async function runWithin<T>(
  limitMs: number,
  work: (onEnd: OnEnd) => Promise<T>,
): Promise<T> {
  const ends: End[] = [];
  let isOver = false;
  /** Keeps `end` for later, or calls it when nobody else will. */
  const onEnd: OnEnd = (end) => {
    if (isOver) void endOne(end);
    else ends.push(end);
  };
  const message = `The benchmarks took longer than their time limit of ${limitMs / 1000} s.`;
  try {
    return await within(limitMs, message, work(onEnd));
  } finally {
    isOver = true;
    for (const end of ends.toReversed()) await endOne(end);
  }
}
