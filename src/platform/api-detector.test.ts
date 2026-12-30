// The real detector in Chrome: the test ERR-19 asks for, that every check passes.
// The missing cases are tested end to end on the production build, because
// these tests must not mock or delete Web APIs (QA-1).
import { expect, it } from "vitest";
import { describeApiDetectorContract } from "../core/start-check.contract.ts";
import { createApiDetector } from "./api-detector.ts";

describeApiDetectorContract("createApiDetector()", createApiDetector);

// Why opfs-sync-access is probed in a Worker: a page that looked for the method
// itself would call every supported browser unsupported.
it("cannot see createSyncAccessHandle on the main thread", () => {
  expect("createSyncAccessHandle" in FileSystemFileHandle.prototype).toBe(
    false,
  );
});
