// Installing the app from the app menu (BUILD-19), with the real offer of Chrome,
// which makes one only in a persistent profile.
import { appMenu, appMenuItem, openAppMenu } from "./fixtures/app-menu.ts";
import { expect, test as base } from "./fixtures/test.ts";

/** Counts in the page how often the browser is asked to show its prompt. */
type InstallWindow = Window & { quinoaPrompts: number };

/** The items of the app menu while there is no offer. */
const ITEMS = ["Open file", "Dictionaries", "Settings", "About"];

/** Every page of a test is in a new persistent profile of the same device. */
const test = base.extend({
  context: async (
    {
      playwright,
      channel,
      headless,
      baseURL,
      viewport,
      userAgent,
      deviceScaleFactor,
      isMobile,
      hasTouch,
      serviceWorkers,
    },
    use,
  ) => {
    // An empty path is a temporary profile, which goes with the context.
    const context = await playwright.chromium.launchPersistentContext("", {
      channel,
      headless,
      baseURL,
      viewport,
      userAgent,
      deviceScaleFactor,
      isMobile,
      hasTouch,
      serviceWorkers,
    });
    await use(context);
    await context.close();
  },
});

test("offers to install the app in the app menu once the browser does, and has it ask the user", async ({
  page,
}) => {
  // The dialog itself is the browser's, and nobody answers it here.
  await page.addInitScript(() => {
    Object.assign(window, { quinoaPrompts: 0 });
    const { prototype } = Reflect.get(window, "BeforeInstallPromptEvent");
    const { prompt } = prototype;
    prototype.prompt = function () {
      (window as unknown as InstallWindow).quinoaPrompts += 1;
      return prompt.call(this);
    };
  });
  /** How many times the app has called `prompt` in the page. */
  const prompts = () =>
    page.evaluate(() => (window as unknown as InstallWindow).quinoaPrompts);
  await page.goto("/");
  await openAppMenu(page);
  await expect(appMenuItem(page, "Install")).toBeVisible();
  // Not on its own.
  expect(await prompts()).toBe(0);

  await appMenuItem(page, "Install").click();

  await expect.poll(prompts).toBe(1);
  await expect(appMenu(page)).toHaveCount(0);
});

base("has no Install item without the browser's offer", async ({ page }) => {
  await page.goto("/");

  await openAppMenu(page);

  await expect(appMenu(page).getByRole("menuitem")).toHaveText(ITEMS);
});
