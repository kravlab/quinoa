import type { IdGenerator } from "../id-generator.ts";

/** Gives the ids a test can write down: 1, 2, 3 in the last group of a UUID. */
export class FakeIdGenerator implements IdGenerator {
  #given = 0;

  newId(): string {
    this.#given += 1;
    return `00000000-0000-4000-8000-${String(this.#given).padStart(12, "0")}`;
  }
}
