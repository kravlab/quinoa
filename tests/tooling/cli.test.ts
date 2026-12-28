// What the commands of the scripts share: the --wait option and the report.
import { afterEach, describe, expect, it, vi } from "vitest";

import { parseWaitArgs, report } from "../../scripts/cli.ts";

describe("parseWaitArgs", () => {
  it("waits for the default when --wait is not given", () => {
    expect(parseWaitArgs(["preview"], 300)).toEqual({
      positionals: ["preview"],
      waitMs: 300_000,
    });
  });

  it("reads --wait in seconds and leaves it out of the positionals", () => {
    expect(parseWaitArgs(["preview", "--wait", "7"], 300)).toEqual({
      positionals: ["preview"],
      waitMs: 7_000,
    });
  });

  it.each(["soon", "-1"])("gives no wait for --wait=%s", (wait) => {
    expect(parseWaitArgs([`--wait=${wait}`], 300).waitMs).toBeUndefined();
  });

  it("throws for an unknown option, naming it", () => {
    expect(() => parseWaitArgs(["--wiat", "7"], 300)).toThrow("--wiat");
  });
});

describe("report", () => {
  const { exitCode } = process;

  afterEach(() => {
    process.exitCode = exitCode;
    vi.restoreAllMocks();
  });

  /** Catches what `report` prints, by the stream it prints to. */
  function listen() {
    const out: unknown[] = [];
    const err: unknown[] = [];
    vi.spyOn(console, "log").mockImplementation((line) => out.push(line));
    vi.spyOn(console, "error").mockImplementation((line) => err.push(line));
    return { out, err };
  }

  it("prints the lines of a success to stdout and exits with 0", () => {
    const { out, err } = listen();
    report({ code: 0, lines: ["first", "second"] });
    expect({ out, err, code: process.exitCode }).toEqual({
      out: ["first", "second"],
      err: [],
      code: 0,
    });
  });

  it("prints the lines of a failure to stderr and exits with its code", () => {
    const { out, err } = listen();
    report({ code: 7, lines: ["why it failed"] });
    expect({ out, err, code: process.exitCode }).toEqual({
      out: [],
      err: ["why it failed"],
      code: 7,
    });
  });
});
