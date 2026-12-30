import type { IdGenerator } from "../id-generator.ts";

/** The first id that a new FakeIdGenerator gives. */
export const ID_1 = "00000000-0000-4000-8000-000000000001";
/** The second id that it gives. */
export const ID_2 = "00000000-0000-4000-8000-000000000002";
/** The third id that it gives. */
export const ID_3 = "00000000-0000-4000-8000-000000000003";

/** Gives the ids a test can write down: 1, 2, 3 in the last group of a UUID. */
export class FakeIdGenerator implements IdGenerator {
  #given = 0;

  /** Gives the next id in the order, so that a test can foretell it. */
  newId(): string {
    this.#given += 1;
    return `00000000-0000-4000-8000-${String(this.#given).padStart(12, "0")}`;
  }
}
