// The Install button of the warning that storage is not persisted, wherever that
// warning is shown (STORE-18, BUILD-19).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import { STORAGE_NOT_PERSISTED } from "../../../core/codes.ts";
import type { CommandCall } from "../../../core/commands.ts";
import NoticeCard from "../notices/NoticeCard.svelte";
import InlineReport from "./InlineReport.svelte";

const install = page.getByRole("button", { name: "Install", exact: true });

/** Commands that only keep what they were asked to run. */
function recordingCommands() {
  const calls: CommandCall[] = [];
  return { calls, run: (call: CommandCall) => void calls.push(call) };
}

describe("the warning in the dictionary settings", () => {
  it("has the Install button only while the app can be installed", async () => {
    const commands = recordingCommands();
    const props = { report: STORAGE_NOT_PERSISTED, commands };
    const { rerender } = await render(InlineReport, props);
    expect(install.elements()).toEqual([]);

    await rerender({ installAvailable: true });
    await install.click();
    expect(commands.calls).toEqual([{ id: "app.install" }]);

    await rerender({ installAvailable: false });
    expect(install.elements()).toEqual([]);
  });
});

describe("the Notice about a refusal before an import", () => {
  it("has the Install button only while the app can be installed", async () => {
    const commands = recordingCommands();
    const { rerender } = await render(NoticeCard, {
      notice: { id: 1, ...STORAGE_NOT_PERSISTED },
      installAvailable: false,
      commands,
      onclose: () => {},
      held: true,
    });
    expect(install.elements()).toEqual([]);

    await rerender({ installAvailable: true });
    await install.click();

    expect(commands.calls).toEqual([{ id: "app.install" }]);
  });
});
