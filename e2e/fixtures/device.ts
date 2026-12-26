// Which device a test runs on: the projects of playwright.config.ts (QA-14).
import { test } from "@playwright/test";

/**
 * Whether the running test is in the mobile project. The fixtures ask it, so that
 * the tests say what the user does and not how a device takes it.
 */
export const onPhone = () => test.info().project.use.isMobile === true;
