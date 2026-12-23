// Writes the video fixtures of QA-24 with ffmpeg. Everything in them is made up
// by ffmpeg itself, so that no third party's data is committed (QA-20).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Stops ffmpeg from stamping its version, which would change the bytes. */
const BITEXACT = ["-bitexact", "-fflags", "+bitexact", "-map_metadata", "-1"];

/** One encoder thread, because the output of several depends on the machine. */
const VIDEO = ["-pix_fmt", "yuv420p", "-flags:v", "+bitexact", "-threads", "1"];

/** A moving test picture, long enough to play and short enough to commit. */
const PICTURE = [
  "-f",
  "lavfi",
  "-i",
  "testsrc2=size=160x90:rate=25:duration=2",
];

/** A tone at the sample rate that Opus and AAC both take without resampling. */
const TONE = [
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:sample_rate=48000:duration=2",
];

/** H.264, which every target browser plays. */
const H264 = ["-c:v", "libx264", ...VIDEO];

/** HEVC tagged `hvc1`; x265 would otherwise write its settings into the file. */
const HEVC = [
  "-c:v",
  "libx265",
  "-tag:v",
  "hvc1",
  "-x265-params",
  "info=0:log-level=error:pools=1",
  ...VIDEO,
];

/** AAC, the usual sound of an mp4. */
const AAC = ["-c:a", "aac", "-b:a", "64k", "-flags:a", "+bitexact"];

/** Puts the metadata first, so that it loads even when the end is missing. */
const FASTSTART = ["-movflags", "+faststart"];

/**
 * The presentation time in large digits, so that a subtitle timing test can
 * tell from a frame which moment it shows (QA-28).
 */
const CLOCK = [
  "drawtext=font=monospace",
  "fontsize=36",
  "fontcolor=white",
  "x=(w-text_w)/2",
  "y=(h-text_h)/2",
  "text='%{pts\\:hms}'",
].join(":");

/** Encodes one file; the arguments go to ffmpeg as they are, without a shell. */
function ffmpeg(args: string[], output: string): void {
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

/** How each fixture is made, in an order that lets one build on an earlier. */
const recipes: Record<string, (path: string) => void> = {
  "h264-aac.mp4": (path) =>
    ffmpeg([...PICTURE, ...TONE, ...H264, ...AAC, ...FASTSTART], path),
  "vp9-opus.webm": (path) =>
    ffmpeg(
      [
        ...PICTURE,
        ...TONE,
        ...["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "40", "-row-mt", "0"],
        ...VIDEO,
        ...["-c:a", "libopus", "-b:a", "48k", "-flags:a", "+bitexact"],
      ],
      path,
    ),
  "hevc.mp4": (path) => ffmpeg([...PICTURE, ...HEVC, ...FASTSTART], path),
  "hevc-aac.mp4": (path) =>
    ffmpeg([...PICTURE, ...TONE, ...HEVC, ...AAC, ...FASTSTART], path),
  // Cut from the faststart file: its metadata still loads and only decoding
  // fails, later on.
  "truncated.mp4": (path) => {
    const whole = readFileSync(join(dirname(path), "h264-aac.mp4"));
    writeFileSync(path, whole.subarray(0, Math.floor(whole.length * 0.6)));
  },
  // A file whose name promises a video that its content is not.
  "not-a-video.mp4": (path) => writeFileSync(path, "This is not a video.\n"),
  "timecode.mp4": (path) =>
    ffmpeg(
      [
        ...[
          "-f",
          "lavfi",
          "-i",
          "color=c=navy:size=320x180:rate=25:duration=5",
        ],
        ...["-vf", CLOCK],
        ...H264,
        // A keyframe every second, so that a seek lands close to its target.
        ...["-g", "25", "-keyint_min", "25", "-sc_threshold", "0"],
        ...FASTSTART,
      ],
      path,
    ),
};

/** The files of the fixture directory, so that a test can hold it to them. */
export const videoFixtureNames: string[] = Object.keys(recipes);

/** Writes every fixture into `directory`, replacing what is there. */
export function writeVideoFixtures(directory: string): void {
  mkdirSync(directory, { recursive: true });
  for (const [name, write] of Object.entries(recipes)) {
    write(join(directory, name));
  }
}

// Only a direct run writes into the repository; an import, as by the test, must
// not. Node 22 has no `import.meta.main` yet.
if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  writeVideoFixtures(
    fileURLToPath(new URL("../tests/fixtures/video/", import.meta.url)),
  );
}
