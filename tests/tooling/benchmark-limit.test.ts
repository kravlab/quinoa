// What a run of the benchmarks opens is closed however the run ends (QA-19).
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { runWithin } from "../../scripts/benchmark/run-within.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Work that never ends. */
const never = () => new Promise<never>(() => {});

it("gives the result, after it has closed everything, the last opened first", async () => {
  const closed: string[] = [];

  const result = await runWithin(1000, async (onEnd) => {
    onEnd(async () => closed.push("server"));
    onEnd(async () => closed.push("browser"));
    return 7;
  });

  expect(result).toBe(7);
  expect(closed).toEqual(["browser", "server"]);
});

it("closes everything also when the work fails, and fails with its error", async () => {
  const close = vi.fn(async () => {});

  const run = runWithin(1000, async (onEnd) => {
    onEnd(close);
    throw new Error("a wrong result");
  });

  await expect(run).rejects.toThrow("a wrong result");
  expect(close).toHaveBeenCalledOnce();
});

it("fails at the time limit and closes everything", async () => {
  const close = vi.fn(async () => {});

  const run = runWithin(90_000, (onEnd) => {
    onEnd(close);
    return never();
  });
  const outcome = expect(run).rejects.toThrow(
    "The benchmarks took longer than their time limit of 90 s.",
  );
  await vi.advanceTimersByTimeAsync(90_000);

  await outcome;
  expect(close).toHaveBeenCalledOnce();
});

it("closes what the work opens after the time limit", async () => {
  const close = vi.fn(async () => {});

  const run = runWithin(1000, async (onEnd) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    onEnd(close);
  });
  const outcome = expect(run).rejects.toThrow("time limit");
  await vi.advanceTimersByTimeAsync(2000);

  await outcome;
  expect(close).toHaveBeenCalledOnce();
});

it.each([
  [
    "fails",
    () => Promise.reject(new Error("no device")),
    "Not closed: no device",
  ],
  ["hangs", never, "Not closed: no answer within 30 s"],
])(
  "closes the rest and keeps the result when one closing %s",
  async (_case, end, message) => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const close = vi.fn(async () => {});

    const run = runWithin(1000, async (onEnd) => {
      onEnd(close);
      onEnd(end);
      return 7;
    });
    await vi.advanceTimersByTimeAsync(30_000);

    expect(await run).toBe(7);
    expect(close).toHaveBeenCalledOnce();
    expect(logged).toHaveBeenCalledWith(message);
    logged.mockRestore();
  },
);
