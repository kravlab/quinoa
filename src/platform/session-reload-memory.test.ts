// The ReloadMemory of platform on the sessionStorage of Chrome.
import { vi } from "vitest";
import { describeReloadMemoryContract } from "../core/reload-memory.contract.ts";
import { createReloadMemory } from "./session-reload-memory.ts";

describeReloadMemoryContract("createReloadMemory", () => ({
  load: createReloadMemory,
  // No test can block the site data of its own page, so the failure is put in.
  makeUnusable() {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
  },
  dispose() {
    vi.restoreAllMocks();
    sessionStorage.clear();
  },
}));
