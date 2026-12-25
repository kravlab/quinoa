// What every IdGenerator must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
import { describe, expect, it } from "vitest";
import type { IdGenerator } from "./id-generator.ts";

/** Version 4 in the third group, the variant of RFC 9562 in the fourth. */
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeIdGeneratorContract(
  name: string,
  setup: () => IdGenerator,
): void {
  describe(`${name} as IdGenerator`, () => {
    it("gives a UUID of version 4 in lower case", () => {
      expect(setup().newId()).toMatch(UUID_V4);
    });

    it("never gives an id twice", () => {
      const generator = setup();

      const ids = Array.from({ length: 20 }, () => generator.newId());

      expect(new Set(ids).size).toBe(20);
      for (const id of ids) expect(id).toMatch(UUID_V4);
    });
  });
}
