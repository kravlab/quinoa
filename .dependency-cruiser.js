// Layer boundaries of the app (ARCH-4, ARCH-5, ARCH-6, QA-7, QA-29).
// eslint.config.js repeats the UI ones for .svelte files: change both together.

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: "core-imports-no-layer",
      severity: "error",
      from: { path: "^src/core/" },
      to: { path: "^src/(platform|ui|app)/" },
    },
    {
      name: "core-imports-no-svelte",
      severity: "error",
      from: { path: "^src/core/" },
      // Both forms: resolved into node_modules, or left as the specifier.
      to: {
        path: [
          "(^|/)node_modules/(svelte|@sveltejs)/",
          "^(svelte|@sveltejs)(/|$)",
        ],
      },
    },
    {
      name: "ui-imports-no-platform",
      severity: "error",
      from: { path: "^src/ui/" },
      to: { path: "^src/platform/" },
    },
    {
      name: "platform-imports-no-ui",
      severity: "error",
      from: { path: "^src/platform/" },
      // app counts too: it wires the UI, so it sits above platform.
      to: { path: "^src/(ui|app)/" },
    },
    {
      name: "worker-imports-no-ui-or-platform",
      severity: "error",
      from: { path: "^src/platform/worker/" },
      // The rest of platform may rely on the DOM, which a Worker lacks.
      to: { path: "^src/(ui|platform)/", pathNot: "^src/platform/worker/" },
    },
    {
      name: "desktop-and-mobile-are-independent",
      severity: "error",
      from: { path: "^src/ui/(desktop|mobile)/" },
      // $1 is the UI captured in `from`: anything but itself is forbidden.
      to: { path: "^src/ui/(desktop|mobile)/", pathNot: "^src/ui/$1/" },
    },
    {
      name: "shared-ui-imports-no-ui",
      severity: "error",
      from: { path: "^src/ui/shared/" },
      // Through it, one UI would load the other.
      to: { path: "^src/ui/(desktop|mobile)/" },
    },
    {
      name: "nothing-imports-app",
      severity: "error",
      // index.html, the only other importer of app, is not part of the scan.
      from: { pathNot: "^src/app/" },
      to: { path: "^src/app/" },
    },
    {
      name: "scripts-import-no-app-code",
      severity: "error",
      from: { path: "^scripts/" },
      to: { path: "^src/" },
    },
    {
      // The benchmarks measure core and platform alone (QA-19); app is covered above.
      name: "benchmarks-import-no-ui",
      severity: "error",
      from: { path: "^benchmarks/" },
      to: { path: "^src/ui/" },
    },
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Type-only imports are erased by the compiler but still couple layers.
    tsPreCompilationDeps: true,
  },
};
