import { describe, expect, it } from "vitest";
import { describeHasherContract } from "../hasher.contract.ts";
import { FakeHasher } from "./fake-hasher.ts";

describeHasherContract("FakeHasher", () => new FakeHasher());

describe("FakeHasher", () => {
  it("rejects every later digest once told to fail", async () => {
    const hasher = new FakeHasher();
    const cause = new Error("no hashing");

    hasher.failWith(cause);

    await expect(hasher.digest(new Uint8Array())).rejects.toBe(cause);
    await expect(hasher.digest(new Uint8Array())).rejects.toBe(cause);
  });

  it("holds up every later digest until released", async () => {
    const hasher = new FakeHasher();
    const release = hasher.hold();
    let done = 0;
    /** Counts the digests that have ended. */
    const count = () => (done += 1);

    const first = hasher.digest(new Uint8Array()).then(count);
    const second = hasher.digest(new Uint8Array()).then(count);
    // Far more turns than a digest that is not held takes.
    for (let turn = 0; turn < 10; turn++) await Promise.resolve();
    expect(done).toBe(0);

    release();
    await Promise.all([first, second]);
    expect(done).toBe(2);
  });
});
