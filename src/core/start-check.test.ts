import { describe, expect, it } from "vitest";
import {
  findMissingApis,
  REQUIRED_APIS,
  type ApiDetector,
  type RequiredApi,
} from "./start-check.ts";
import { FakeApiDetector } from "./testing/fake-api-detector.ts";

describe("REQUIRED_APIS", () => {
  // Compared with a literal so that neither an optional API nor a forgotten one
  // can slip in unnoticed (ERR-19).
  it("lists the APIs that block start and no optional one", () => {
    expect(REQUIRED_APIS).toEqual([
      "web-assembly",
      "worker",
      "opfs-sync-access",
      "web-locks",
      "broadcast-channel",
      "indexed-db",
      "crypto-digest",
      "crypto-random-uuid",
      "storage-estimate",
      "storage-persist",
      "legacy-text-decoder",
      "service-worker",
    ]);
  });
});

describe("findMissingApis", () => {
  it("reports nothing missing when the browser has every API", async () => {
    await expect(findMissingApis(new FakeApiDetector())).resolves.toEqual([]);
  });

  it("lists the missing APIs in the order of REQUIRED_APIS", async () => {
    const detector = new FakeApiDetector(["service-worker", "web-assembly"]);

    await expect(findMissingApis(detector)).resolves.toEqual([
      "web-assembly",
      "service-worker",
    ]);
  });

  // Start waits for this check, so one slow probe must not delay the next one.
  it("asks about every API without waiting for earlier answers", () => {
    const asked: RequiredApi[] = [];
    const neverAnswers: ApiDetector = {
      isAvailable(api) {
        asked.push(api);
        return new Promise(() => {});
      },
    };

    void findMissingApis(neverAnswers);

    expect(asked).toEqual(REQUIRED_APIS);
  });
});
