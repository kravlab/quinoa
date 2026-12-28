// A service worker that does nothing but wait and take over when it is told to, as
// that of the build does (BUILD-10). JavaScript and no TypeScript, so that it is
// served as it is: the browser runs it as a classic script.
//
// With `replaces` in its URL it deletes the cache of that name while it is activated,
// as that of the build does with the files of the last version, and takes its time.
/* global URL, setTimeout */
const replaced = new URL(globalThis.location.href).searchParams.get("replaces");
if (replaced) {
  globalThis.addEventListener("activate", (event) =>
    event.waitUntil(
      new Promise((resolve) => setTimeout(resolve, 1000)).then(() =>
        globalThis.caches.delete(replaced),
      ),
    ),
  );
}

globalThis.addEventListener("message", ({ data }) => {
  if (data?.type === "SKIP_WAITING") globalThis.skipWaiting();
});
