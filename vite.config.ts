// The production build and `vite preview`, which is the end-to-end test server.
// The other test levels have their own vitest.config.ts and do not read this.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

import { buildVersion } from "./scripts/build-version.ts";
import { headersPlugin } from "./scripts/vite-headers-plugin.ts";
import { licensePlugin } from "./scripts/vite-license-plugin.ts";
import { messagesPlugin } from "./scripts/vite-messages-plugin.ts";
import { pwaPlugin } from "./scripts/vite-pwa.ts";
import { workerSettings } from "./scripts/vite-worker-settings.ts";
import { DECODER_CACHE } from "./src/platform/decoder-cache.ts";
import { t, type MessageKey } from "./src/ui/shared/messages.ts";
import { FFMPEG_RELEASE } from "./src/ui/shared/settings/licence-files.ts";

export default defineConfig({
  plugins: [
    svelte(),
    headersPlugin(),
    // scripts import no application code (QA-7), so the catalog is passed in
    // here. A key read from markup is unchecked: the plugin rejects unknown ones.
    messagesPlugin({ lookup: (key) => t(key as MessageKey) }),
    // The text of the decoder's licence, which the repository holds only inside
    // the source of FFmpeg.
    licensePlugin({
      archive: `public/decoder-source/${FFMPEG_RELEASE}.tar.xz`,
      member: `${FFMPEG_RELEASE}/COPYING.LGPLv2.1`,
      fileName: "licenses/LGPL-2.1.txt",
    }),
    pwaPlugin({
      name: t("app.name"),
      // The decoder of old video formats is downloaded when the user asks, and
      // its source is there for whoever wants it (ADR 0005).
      onRequest: {
        directory: "src/platform/worker/conversion/libav",
        cacheName: DECODER_CACHE,
      },
      servedOnly: ["decoder-source"],
    }),
  ],
  // The commit that is built, for About and the console (BUILD-23).
  define: {
    "import.meta.env.QUINOA_BUILD_VERSION": JSON.stringify(
      buildVersion(import.meta.dirname),
    ),
  },
  ...workerSettings,
});
