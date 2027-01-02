// The files of the licences and of the corresponding source of the decoder that
// the app serves on its own site (ADR 0005, LGPL 2.1), which About links to.

/** The licence texts, which the build puts there, with the text of each link. */
export const LICENCE_FILES = [
  { path: "/licenses/third-party.txt", text: "about.third-party" },
  { path: "/licenses/LGPL-2.1.txt", text: "about.lgpl" },
] as const;

/** Where the source of the decoder is served. */
export const DECODER_SOURCE_PATH = "/decoder-source/";

/**
 * The release of FFmpeg in the decoder, as its archive and the folder in it are named.
 * The build takes the text of the LGPL from there.
 */
export const FFMPEG_RELEASE = "ffmpeg-9.0.2";

/** The names of all its files, as `public/decoder-source` holds them. */
export const DECODER_SOURCE_FILES = [
  "README.md",
  "build.sh",
  "fragments.json",
  "changes.diff",
  `${FFMPEG_RELEASE}.tar.xz`,
  "libav.js-6.11.9.0.2.tar.xz",
  "emfiberthreads-1.3.tar.gz",
] as const;
