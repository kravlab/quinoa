// The build version that About shows and the console logs (BUILD-23).
import { execFileSync } from "node:child_process";

/** The full hash of the commit that is checked out in `directory`. */
export function buildVersion(directory: string): string {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: directory,
      encoding: "utf8",
      // What git says goes into the cause of the error, not onto the console.
      stdio: "pipe",
    }).trim();
  } catch (cause) {
    throw new Error(
      "The build version is the commit hash of HEAD, which `git rev-parse HEAD` could not give. Build inside a git repository that has a commit.",
      { cause },
    );
  }
}
