// The server of the end-to-end tests on every device: `vite preview` of the build
// that is already in dist, which sends the headers of headers.json (QA-10).

/** Fixed, so that the tests know where to go; a taken port stops the run. */
export const PREVIEW_PORT = 4173;

/** Where the tests load the app from. */
export const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}`;

/** The `webServer` of a Playwright configuration. */
export const previewServer = {
  command: `pnpm exec vite preview --port ${PREVIEW_PORT} --strictPort`,
  url: PREVIEW_URL,
  // Another server on the port could serve an old build.
  reuseExistingServer: false,
};
