// The parts that the scripts of the video fixtures share: the made-up picture
// and sound, the encoder settings that keep the bytes the same, and the calls.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

/** Stops ffmpeg from stamping its version, which would change the bytes. */
const BITEXACT = ["-bitexact", "-fflags", "+bitexact", "-map_metadata", "-1"];

/** One encoder thread, because the output of several depends on the machine. */
export const VIDEO = [
  "-pix_fmt",
  "yuv420p",
  "-flags:v",
  "+bitexact",
  "-threads",
  "1",
];

/** A moving test picture, long enough to play and short enough to commit. */
export const picture = (seconds: number, rate = 25, size = "160x90") => [
  "-f",
  "lavfi",
  "-i",
  `testsrc2=size=${size}:rate=${rate}:duration=${seconds}`,
];

/** A tone at the sample rate that Opus and AAC both take without resampling. */
export const tone = (hertz: number, seconds: number) => [
  "-f",
  "lavfi",
  "-i",
  `sine=frequency=${hertz}:sample_rate=48000:duration=${seconds}`,
];

/** The picture of the short clips. */
export const PICTURE = picture(2);

/** The sound of the short clips. */
export const TONE = tone(440, 2);

/** A keyframe every second, so that a seek lands close to its target. */
export const keyframes = (rate = 25) => [
  "-g",
  `${rate}`,
  "-keyint_min",
  `${rate}`,
];

/** H.264, which every target browser plays. */
export const H264 = ["-c:v", "libx264", ...VIDEO];

/** Keeps x264 from adding keyframes of its own between the regular ones. */
export const h264Keyframes = (rate?: number) => [
  ...keyframes(rate),
  ...["-sc_threshold", "0"],
];

/** AAC, the usual sound of an mp4. */
export const AAC = ["-c:a", "aac", "-b:a", "64k", "-flags:a", "+bitexact"];

/** Encodes one file; the arguments go to ffmpeg as they are, without a shell. */
export function ffmpeg(args: string[], output: string): void {
  execFileSync("ffmpeg", [
    "-nostdin",
    "-loglevel",
    "error",
    "-y",
    ...args,
    ...BITEXACT,
    output,
  ]);
}

/** How each file of a directory is made, by its name. */
export type Recipes = Record<string, (path: string) => void>;

/**
 * Writes the file of every recipe into `directory`, replacing what is there, in
 * the order of the recipes.
 */
export function writeRecipes(directory: string, recipes: Recipes): void {
  mkdirSync(directory, { recursive: true });
  for (const [name, write] of Object.entries(recipes)) {
    write(join(directory, name));
  }
}
