// Real uncaught errors, in a frame of their own: in the window of the test
// Vitest would see them too and fail the run.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { watchUncaughtErrors } from "./uncaught-errors.ts";

/** A new window, gone when the test ends, with the causes reported from it. */
function watchedWindow() {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  onTestFinished(() => frame.remove());
  const target = frame.contentWindow as Window & typeof globalThis;
  const causes: unknown[] = [];
  watchUncaughtErrors((cause) => causes.push(cause), target);
  return {
    target,
    causes,
    /** Runs `code` as a script of the window. */
    run(code: string) {
      const script = target.document.createElement("script");
      script.textContent = code;
      target.document.body.append(script);
    },
  };
}

describe("watchUncaughtErrors()", () => {
  it("reports what was thrown and not caught", async () => {
    const { target, causes, run } = watchedWindow();

    run("throw (globalThis.thrown = new Error('boom'))");

    await vi.waitFor(() => expect(causes).toHaveLength(1));
    expect(causes[0]).toBe(Reflect.get(target, "thrown"));
  });

  it("reports the reason of a rejection nobody handled", async () => {
    const { target, causes, run } = watchedWindow();

    run("Promise.reject((globalThis.reason = { status: 7 }))");

    await vi.waitFor(() => expect(causes).toHaveLength(1));
    expect(causes[0]).toBe(Reflect.get(target, "reason"));
  });

  // The error itself does not leave the Worker: the window learns only what was
  // thrown, as text, and where.
  it("reports an uncaught error of a Worker with its place", async () => {
    const { target, causes } = watchedWindow();
    const code = "\n  throw new RangeError('worker boom');";
    const url = URL.createObjectURL(
      new Blob([code], { type: "text/javascript" }),
    );
    onTestFinished(() => URL.revokeObjectURL(url));

    const worker = new target.Worker(url);
    onTestFinished(() => worker.terminate());

    await vi.waitFor(() => expect(causes).toHaveLength(1));
    expect(causes[0]).toBeInstanceOf(Error);
    // The second line of the script, at the `new` in it.
    expect(causes[0]).toMatchObject({
      message: `Uncaught RangeError: worker boom (${url}:2:9)`,
    });
  });

  it("does not report a picture that could not be loaded", async () => {
    const { target, causes, run } = watchedWindow();
    const picture = target.document.createElement("img");
    const failed = new Promise((resolve) =>
      picture.addEventListener("error", resolve),
    );
    picture.src = "data:image/png,broken";
    target.document.body.append(picture);
    await failed;

    run("throw 'later'");

    // The later error has come, so the one of the picture is not on its way.
    await vi.waitFor(() => expect(causes).toContain("later"));
    expect(causes).toEqual(["later"]);
  });
});
