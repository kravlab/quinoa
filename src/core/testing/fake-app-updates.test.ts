import { describeAppUpdatesContract } from "../app-updates.contract.ts";
import { FakeAppUpdates } from "./fake-app-updates.ts";

describeAppUpdatesContract("FakeAppUpdates", () => {
  const updates = new FakeAppUpdates();
  return {
    install: async () => updates.install(),
    openTab: async () => updates,
    async openReplacedTab() {
      updates.replaceUnheard();
      return updates;
    },
    dispose: async () => {},
  };
});
