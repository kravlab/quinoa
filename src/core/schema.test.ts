import { describe, expect, it } from "vitest";
import {
  MIGRATIONS,
  SCHEMA_VERSION,
  toCurrentSchema,
  type Migration,
} from "./schema.ts";

/** Two made-up migrations; each marks what it was given. */
const TWO_MIGRATIONS: readonly Migration[] = [
  {
    appSettings: (content) => ({ settingsAt2: content }),
    videoStates: (content) => ({ stateAt2: content }),
    dictionaryList: (content) => ({ listAt2: content }),
  },
  {
    appSettings: (content) => ({ settingsAt3: content }),
    videoStates: (content) => ({ stateAt3: content }),
    dictionaryList: (content) => ({ listAt3: content }),
  },
];

/** A record of version 1. */
const RECORD = {
  id: "11111111-1111-4111-8111-111111111111",
  key: "a",
  schemaVersion: 1,
  modifiedAt: 1000,
  deleted: false,
  content: "old",
} as const;

describe("schema", () => {
  it("is at version 1, which nothing migrates to", () => {
    expect(SCHEMA_VERSION).toBe(1);
    expect(MIGRATIONS).toEqual([]);
  });

  it("carries a record through every later version, by its kind", () => {
    expect(toCurrentSchema("videoStates", RECORD, TWO_MIGRATIONS)).toEqual({
      ...RECORD,
      schemaVersion: 3,
      content: { stateAt3: { stateAt2: "old" } },
    });
    expect(toCurrentSchema("appSettings", RECORD, TWO_MIGRATIONS)).toEqual({
      ...RECORD,
      schemaVersion: 3,
      content: { settingsAt3: { settingsAt2: "old" } },
    });
    expect(toCurrentSchema("dictionaryList", RECORD, TWO_MIGRATIONS)).toEqual({
      ...RECORD,
      schemaVersion: 3,
      content: { listAt3: { listAt2: "old" } },
    });
  });

  it("runs only the migrations that a record has not had", () => {
    const record = { ...RECORD, schemaVersion: 2 };

    expect(toCurrentSchema("videoStates", record, TWO_MIGRATIONS)).toEqual({
      ...RECORD,
      schemaVersion: 3,
      content: { stateAt3: "old" },
    });
  });

  it("only stamps the version on a tombstone, which has no content", () => {
    const { id, key, modifiedAt } = RECORD;
    const tombstone = { id, key, modifiedAt, deleted: true } as const;

    expect(
      toCurrentSchema(
        "videoStates",
        { ...tombstone, schemaVersion: 1 },
        TWO_MIGRATIONS,
      ),
    ).toEqual({ ...tombstone, schemaVersion: 3 });
  });

  it("leaves a record of the current version as it is", () => {
    expect(toCurrentSchema("videoStates", RECORD)).toEqual(RECORD);
  });
});
