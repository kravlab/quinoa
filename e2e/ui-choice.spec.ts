// The UI choice in Settings (UI-3, QA-14). That a start without one takes the UI of
// the primary pointer (UI-2) is in start.spec.ts.
import { chooseUi, expectUi } from "./fixtures/app-menu.ts";
import { test } from "./fixtures/test.ts";

test("starts the UI chosen in Settings from the next start on, until the choice is Auto again", async ({
  page,
  isMobile,
}) => {
  const own = isMobile ? "mobile" : "desktop";
  const other = isMobile ? "desktop" : "mobile";
  await page.goto("/");

  await chooseUi(page, isMobile ? "Desktop" : "Mobile");

  await expectUi(page, own);
  await page.reload();
  await expectUi(page, other);

  await chooseUi(page, "Auto");

  await expectUi(page, other);
  await page.reload();
  await expectUi(page, own);
});
