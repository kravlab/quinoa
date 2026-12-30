// Read by the Vite plugin, in the build and in tests, and by svelte-check.

/** @type {import("@sveltejs/vite-plugin-svelte").SvelteConfig} */
export default {
  compilerOptions: {
    /**
     * Runes mode for the project's components only: dependencies ship legacy
     * ones, such as the wrapper the component tests render through.
     */
    runes: ({ filename }) =>
      filename.includes("node_modules") ? undefined : true,
  },
};
