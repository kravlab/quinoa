// The core TypeScript project offers no environment globals (ARCH-20, ARCH-21).
import { describe, expect, it } from "vitest";

import { checkFixture, type TypeCheckResult } from "./typecheck-fixture.ts";

/** Checks one core source file with the real core project. */
function checkCore(source: string): TypeCheckResult {
  return checkFixture(
    "tsconfig.core.json",
    ["tsconfig.base.json", "src/core/globals.d.ts"],
    {
      "src/core/a.ts": source,
    },
  );
}

describe("core project", () => {
  it("can cancel through AbortController and watch its AbortSignal", () => {
    const source = `
export function cancel(): unknown {
  const controller = new AbortController();
  const signal: AbortSignal = controller.signal;
  const listener = (): void => {};
  signal.addEventListener('abort', listener, { once: true });
  signal.removeEventListener('abort', listener);
  signal.throwIfAborted();
  controller.abort('reason');
  controller.abort();
  const aborted: boolean = signal.aborted;
  return aborted ? signal.reason : undefined;
}
`;

    expect(checkCore(source)).toEqual({ failed: false, errors: [] });
  });

  it.each(["timeout(1)", "any([])", "abort()"])(
    "has no static AbortSignal.%s",
    (call) => {
      const result = checkCore(`export const signal = AbortSignal.${call};\n`);

      expect(result.failed).toBe(true);
      expect(result.errors).toEqual([
        expect.stringContaining("'AbortSignal' only refers to a type"),
      ]);
    },
  );

  it("can listen to no event of an AbortSignal but abort", () => {
    const result = checkCore(
      "export const listen = (signal: AbortSignal): void => signal.addEventListener('click', () => {});\n",
    );

    expect(result.failed).toBe(true);
    expect(result.errors).toEqual([expect.stringContaining(`'"click"'`)]);
  });

  it.each([
    ["URL", "export const a = new URL('https://example.com');\n"],
    ["structuredClone", "export const a = structuredClone(1);\n"],
    ["queueMicrotask", "queueMicrotask(() => {});\n"],
    ["EventTarget", "export const a = new EventTarget();\n"],
    ["performance", "export const a = performance.now();\n"],
    ["console", "console.log('a');\n"],
    ["TextDecoder", "export const a = new TextDecoder();\n"],
    ["setTimeout", "setTimeout(() => {}, 0);\n"],
  ])("has no %s", (name, source) => {
    const result = checkCore(source);

    expect(result.failed).toBe(true);
    expect(result.errors).toEqual([
      expect.stringContaining(`Cannot find name '${name}'`),
    ]);
  });
});
