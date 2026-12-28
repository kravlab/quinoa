// What the build writes into the app besides what Vite itself declares.

interface ImportMetaEnv {
  /** The commit that was built, from the Vite configuration (BUILD-23). */
  readonly QUINOA_BUILD_VERSION: string;
}
