// The Install button of the warning that storage is not persisted, wherever that
// warning is shown (STORE-18, BUILD-19).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import { STORAGE_NOT_PERSISTED } from "../../../core/codes.ts";
import { createValue } from "../../../core/observable.ts";
import NoticeCard from "../notices/NoticeCard.svelte";
import { recordingCommands } from "../testing/recording-commands.ts";
import InlineReport from "./InlineReport.svelte";

const install = page.getByRole("button", { name: "Install", exact: true });

/** Recording commands of which installing is available once a test says so. */
function installCommands() {
  const installable = createValue(false);
  return {
    installable,
    ...recordingCommands({ "app.install": installable }),
  };
}

describe("the warning in the dictionary settings", () => {
  it("has the Install button only while the app can be installed", async () => {
    const { calls, commands, installable } = installCommands();
    await render(InlineReport, { report: STORAGE_NOT_PERSISTED, commands });
    expect(install.elements()).toEqual([]);

    installable.set(true);
    await install.click();
    expect(calls).toEqual([{ id: "app.install" }]);

    installable.set(false);
    await expect.element(install).not.toBeInTheDocument();
  });
});

describe("the Notice about a refusal before an import", () => {
  it("has the Install button only while the app can be installed", async () => {
    const { calls, commands, installable } = installCommands();
    await render(NoticeCard, {
      notice: { id: 1, ...STORAGE_NOT_PERSISTED },
      commands,
      onclose: () => {},
      held: true,
    });
    expect(install.elements()).toEqual([]);

    installable.set(true);
    await install.click();

    expect(calls).toEqual([{ id: "app.install" }]);
  });
});
