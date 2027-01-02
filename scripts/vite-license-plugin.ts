// Puts a licence text into the site out of a source archive of the repository,
// which holds no other copy of it (ADR 0005, LGPL 2.1).
import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";

import type { Plugin } from "vite";

/** One file of a `.tar.xz` archive and the place it has in the site. */
export interface ArchivedFile {
  /** The archive, relative to the root of the build. */
  readonly archive: string;
  /** The path of the file inside the archive. */
  readonly member: string;
  /** The path under which the site serves it. */
  readonly fileName: string;
}

/**
 * The bytes of `member` of `archive`. Node unpacks no xz, so the `tar` of the
 * machine does it, which calls `xz`.
 */
async function unpack(archive: string, member: string): Promise<Buffer> {
  try {
    const { stdout } = await promisify(execFile)(
      "tar",
      ["-xOf", archive, member],
      { encoding: "buffer" },
    );
    return stdout;
  } catch (cause) {
    throw new Error(
      `cannot take ${member} out of ${archive}; the programs tar and xz must be installed: ${(cause as Error).message}`,
      { cause },
    );
  }
}

/** Writes the file into the build and serves it from the development server. */
export function licensePlugin({
  archive,
  member,
  fileName,
}: ArchivedFile): Plugin {
  let path = "";
  return {
    name: "quinoa:license",
    configResolved(config) {
      path = resolve(config.root, archive);
    },
    async generateBundle() {
      const source = await unpack(path, member);
      this.emitFile({ type: "asset", fileName, source });
    },
    // A preview serves the build, which has the file.
    configureServer(server) {
      server.middlewares.use(`/${fileName}`, (_request, response, next) => {
        unpack(path, member).then((text) => {
          response.setHeader("Content-Type", "text/plain; charset=utf-8");
          response.end(text);
        }, next);
      });
    },
  };
}
