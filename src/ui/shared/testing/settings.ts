// How the tests of the UI find Settings and About, and what is in them.
import { page } from "vitest/browser";

/** The open Settings. */
export const settingsPanel = page.getByRole("region", {
  name: "Settings",
  exact: true,
});

/** The open About. */
export const aboutPanel = page.getByRole("region", {
  name: "About",
  exact: true,
});

/** The buttons of the UI choice. */
const uiChoiceButtons = settingsPanel
  .getByRole("group", { name: "Interface" })
  .getByRole("button");

/** The button of the UI choice with this name. */
export const uiChoiceButton = (name: string) =>
  settingsPanel.getByRole("button", { name, exact: true });

/** Whether each button of the UI choice is pressed, by name. */
export const uiChoices = () =>
  Object.fromEntries(
    uiChoiceButtons
      .elements()
      .map((each) => [each.textContent.trim(), each.ariaPressed === "true"]),
  );
