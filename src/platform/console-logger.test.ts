import { describe, expect, it } from "vitest";
import type { Level } from "../core/codes.ts";
import { describeLoggerContract } from "../core/logger.contract.ts";
import type { LogEntry } from "../core/logger.ts";
import { createConsoleLogger, type ConsoleSink } from "./console-logger.ts";

/** A console that keeps what it is called with, and prints nothing. */
function recordingConsole() {
  const calls: { method: keyof ConsoleSink; args: unknown[] }[] = [];
  /** The console method called `method`. */
  const record =
    (method: keyof ConsoleSink) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
    };
  const sink: ConsoleSink = {
    error: record("error"),
    warn: record("warn"),
    info: record("info"),
  };
  return { sink, calls };
}

describeLoggerContract("createConsoleLogger()", () => {
  const { sink, calls } = recordingConsole();
  return {
    logger: createConsoleLogger(sink),
    written: () =>
      calls.map(({ args: [code, details, cause] }) => ({
        ...(details as Pick<LogEntry, "level" | "params">),
        code: code as LogEntry["code"],
        cause,
      })),
  };
});

describe("createConsoleLogger()", () => {
  it.each<[Level, keyof ConsoleSink]>([
    ["error", "error"],
    ["warning", "warn"],
    ["log-only", "info"],
  ])("writes an entry of level %s with console.%s", (level, method) => {
    const { sink, calls } = recordingConsole();

    createConsoleLogger(sink).log({
      code: "app.unexpected-error",
      level,
      params: {},
    });

    expect(calls.map((call) => call.method)).toEqual([method]);
  });
});
