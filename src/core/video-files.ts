// Which picked files are videos (OPEN-14).

/** The extensions of a video, whether or not the browser can play it. */
export const VIDEO_EXTENSIONS = [
  "mp4",
  "m4v",
  "mov",
  "webm",
  "mkv",
  "ogv",
  "avi",
  "wmv",
  "flv",
  "ts",
  "m2ts",
  "mts",
  "mpg",
  "mpeg",
  "3gp",
  "vob",
  "asf",
  "divx",
  "m2t",
] as const;

/** Whether a file of this name is a video; its content is never looked at. */
export function isVideoFile(name: string): boolean {
  const lowerCase = name.toLowerCase();
  return VIDEO_EXTENSIONS.some((extension) =>
    lowerCase.endsWith(`.${extension}`),
  );
}
