// The page is a stand-in: a real one would take the test with it. How Chrome loses a
// reload is shown end to end, in update-recovery.spec.ts.
import { expect, it } from "vitest";
import { createPageReload } from "./page-reload.ts";

/** A page that lives on whatever it is asked for, and the list of that. */
function pageThatStays() {
  const asked: string[] = [];
  return {
    asked,
    stop: () => void asked.push("stop"),
    location: { reload: () => void asked.push("reload") },
  };
}

it("reloads the page and gives up nothing that it still loads", () => {
  const page = pageThatStays();

  createPageReload(page)();

  expect(page.asked).toEqual(["reload"]);
});

it("gives up the reload before, which may be lost, for each further one (BUILD-13)", () => {
  const page = pageThatStays();
  const reloadPage = createPageReload(page);

  reloadPage();
  reloadPage();
  reloadPage();

  expect(page.asked).toEqual(["reload", "stop", "reload", "stop", "reload"]);
});
