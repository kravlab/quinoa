// Runs once before the tests of the update, and only when they run (QA-12).
import { test } from "@playwright/test";

import { buildNewVersion } from "./fixtures/new-version.ts";

test("build the new version of the app", async () => {
  await buildNewVersion();
});
