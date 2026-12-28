// The production build and `vite preview`, which is the end-to-end test server.
// The other test levels have their own vitest.config.ts and do not read this.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

import { buildVersion } from "./scripts/build-version.ts";
import { headersPlugin } from "./scripts/vite-headers-plugin.ts";
import { messagesPlugin } from "./scripts/vite-messages-plugin.ts";
import { pwaPlugin } from "./scripts/vite-pwa.ts";
import { workerSettings } from "./scripts/vite-worker-settings.ts";
import { t, type MessageKey } from "./src/ui/shared/messages.ts";

export default defineConfig({
  plugins: [
    svelte(),
    headersPlugin(),
    // scripts import no application code (QA-7), so the catalog is passed in
    // here. A key read from markup is unchecked: the plugin rejects unknown ones.
    messagesPlugin({ lookup: (key) => t(key as MessageKey) }),
    pwaPlugin({ name: t("app.name") }),
  ],
  // The commit that is built, for About and the console (BUILD-23).
  define: {
    "import.meta.env.QUINOA_BUILD_VERSION": JSON.stringify(
      buildVersion(import.meta.dirname),
    ),
  },
  ...workerSettings,
});
