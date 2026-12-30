// A real registration in Chrome, of a service worker of the tests: its scope is
// its own directory, so it never answers for the page the tests run in.
import { expect, it, onTestFinished } from "vitest";
import { registerServiceWorker } from "./service-worker-registration.ts";

/** The script of the tests that does nothing. */
const SCRIPT = new URL("./testing/idle-service-worker.js", import.meta.url)
  .href;

/** The registration that covers the directory of the script, if there is one. */
const registration = () => navigator.serviceWorker.getRegistration(SCRIPT);

it("registers the script as a service worker", async () => {
  onTestFinished(async () => void (await (await registration())?.unregister()));

  await registerServiceWorker(SCRIPT);

  const { installing, waiting, active } = (await registration())!;
  expect((installing ?? waiting ?? active)?.scriptURL).toBe(SCRIPT);
});

it("rejects when there is no such script", async () => {
  const missing = new URL("./missing-service-worker.js", SCRIPT).href;

  await expect(registerServiceWorker(missing)).rejects.toThrow(missing);
});
