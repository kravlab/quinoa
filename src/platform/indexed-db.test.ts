// The errors of a write are constructed: no test can fill the storage.
import { describe, expect, it } from "vitest";
import { StorageFullError } from "../core/app-storage.ts";
import { ignorePlatformFailure, toWriteError } from "./indexed-db.ts";

/** The error as newer browsers have it: a class of its own, with details. */
class QuotaExceededError extends DOMException {
  readonly quota = 100;

  /** Makes the error with the name by which a full storage is known. */
  constructor() {
    super("full", "QuotaExceededError");
  }
}

describe("toWriteError", () => {
  it.each([
    ["a DOMException", new DOMException("full", "QuotaExceededError")],
    ["its own class", new QuotaExceededError()],
  ])(
    "makes a StorageFullError of an exceeded quota given as %s",
    (_, cause) => {
      const error = toWriteError(cause);

      expect(error).toBeInstanceOf(StorageFullError);
      expect(error).toHaveProperty("cause", cause);
    },
  );

  it.each([new DOMException("no", "AbortError"), new Error("broken"), null])(
    "leaves any other reason as it is: %s",
    (cause) => {
      expect(toWriteError(cause)).toBe(cause);
    },
  );
});

describe("ignorePlatformFailure", () => {
  it.each([
    new DOMException("the connection is closed", "InvalidStateError"),
    new DOMException("the browser gave the transaction up", "AbortError"),
    new DOMException("the disk is broken", "UnknownError"),
    new StorageFullError(),
  ])("takes %s", (cause) => {
    expect(() => ignorePlatformFailure(cause)).not.toThrow();
  });

  it.each([
    new TypeError("a mistake of ours"),
    new DOMException("no such object store", "NotFoundError"),
  ])("throws an error of our own code again: %s", (cause) => {
    expect(() => ignorePlatformFailure(cause)).toThrow(cause);
  });
});
