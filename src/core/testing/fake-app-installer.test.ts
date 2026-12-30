import { describeAppInstallerContract } from "../app-installer.contract.ts";
import { FakeAppInstaller } from "./fake-app-installer.ts";

describeAppInstallerContract("FakeAppInstaller", () => {
  const appInstaller = new FakeAppInstaller();
  return {
    appInstaller,
    offer: () => appInstaller.offer(),
    refuse: (cause) => appInstaller.refusePrompt(cause),
    install: () => appInstaller.install(),
    prompts: () => appInstaller.prompts,
  };
});
