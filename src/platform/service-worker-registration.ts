// The service worker that keeps the whole app for a start without a network
// (BUILD-7). The build writes its script, so a development server has none.

/**
 * Registers the service worker, which then downloads every file of the build: call
 * it once the app has started, or it slows that down. Rejects when the browser
 * refuses it or cannot get the script; the app works without it, but only online.
 */
export async function registerServiceWorker(script = "/sw.js"): Promise<void> {
  // What it resolves with is not read: under Playwright, which can block service
  // workers, that is undefined.
  await navigator.serviceWorker.register(script);
}
