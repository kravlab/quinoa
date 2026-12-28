import { describeReloadMemoryContract } from "../reload-memory.contract.ts";
import { FakeReloadMemory } from "./fake-reload-memory.ts";

describeReloadMemoryContract("FakeReloadMemory", () => {
  const memory = new FakeReloadMemory();
  return {
    load: () => memory,
    makeUnusable: () => memory.makeUnusable(),
    dispose() {},
  };
});
