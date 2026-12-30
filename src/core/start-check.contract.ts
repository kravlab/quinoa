// What every ApiDetector must do where Quinoa is supported (QA-2). The same suite
// checks the platform implementation in Chrome and the fake the unit tests use,
// so that the fake cannot drift from the real thing.
//
// It covers only the available answer. A supported browser has every API, and
// QA-1 forbids mocking Web APIs, so the `false` answer is not in the contract:
// the unit tests of findMissingApis cover it with the fake, and
// e2e/unsupported.spec.ts covers it end to end.
import { describe, expect, it } from "vitest";
import { REQUIRED_APIS, type ApiDetector } from "./start-check.ts";

/**
 * Runs the contract against one implementation. `create` is called once per test,
 * so that no test sees what another left in the detector. Call it only in an
 * environment that supports Quinoa, where nothing is missing.
 */
export function describeApiDetectorContract(
  name: string,
  create: () => ApiDetector,
): void {
  describe(`${name} as ApiDetector`, () => {
    it.each(REQUIRED_APIS)("reports %s as available", async (api) => {
      await expect(create().isAvailable(api)).resolves.toBe(true);
    });

    // A detector may probe with real resources, which must not change what the
    // next question gets.
    it("gives the same answers when asked again", async () => {
      const detector = create();
      /** The whole list at once, as start asks, so that probes also overlap. */
      const askAll = () =>
        Promise.all(REQUIRED_APIS.map((api) => detector.isAvailable(api)));
      const first = await askAll();

      await expect(askAll()).resolves.toEqual(first);
    });
  });
}
