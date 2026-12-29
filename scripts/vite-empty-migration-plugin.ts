// Gives a build of the app a schema that is one version higher, for the end-to-end
// tests of the update (QA-12). The build that is deployed does not have this plugin.
import { resolve } from "node:path";

import type { Plugin } from "vite";

/** The module that holds the migrations, and the constant in it. */
const SCHEMA = "src/core/schema.ts";
const MIGRATIONS = "MIGRATIONS";

/** A migration, as text, that leaves the content of every kind of record as it is. */
const EMPTY =
  "{ appSettings: (content) => content, videoStates: (content) => content, dictionaryList: (content) => content }";

/**
 * Adds an empty migration after the last one of the app. Fails the build when it
 * finds no place for it: the tests would else run without the higher version.
 */
export function emptyMigrationPlugin(): Plugin {
  let schema = "";
  let added = false;
  return {
    name: "quinoa:empty-migration",
    configResolved(config) {
      schema = resolve(config.root, SCHEMA);
    },
    // Runs after Vite has taken the types away, so that it reads plain JavaScript.
    transform(code, id) {
      if (id !== schema) return;
      const list = this.parse(code)
        .body.flatMap((node) =>
          node.type === "ExportNamedDeclaration" &&
          node.declaration?.type === "VariableDeclaration"
            ? node.declaration.declarations
            : [],
        )
        .find(({ id }) => id.type === "Identifier" && id.name === MIGRATIONS);
      if (!list?.init) this.error(`${SCHEMA} has no constant ${MIGRATIONS}`);
      const { start, end } = list.init;
      added = true;
      // Around whatever is there, so that it need not be a list written out.
      const all = `[...(${code.slice(start, end)}), ${EMPTY}]`;
      return { code: code.slice(0, start) + all + code.slice(end), map: null };
    },
    buildEnd(error) {
      // An error of the build itself says more.
      if (!error && !added) this.error(`${SCHEMA} is not part of this build`);
    },
  };
}
