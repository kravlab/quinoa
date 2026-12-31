// Writes the video fixtures of QA-24 with ffmpeg. Everything in them is made up
// by ffmpeg itself, so that no third party's data is committed (QA-20).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Stops ffmpeg from stamping its version, which would change the bytes. */
const BITEXACT = ["-bitexact", "-fflags", "+bitexact", "-map_metadata", "-1"];

/** One encoder thread, because the output of several depends on the machine. */
const VIDEO = ["-pix_fmt", "yuv420p", "-flags:v", "+bitexact", "-threads", "1"];

/** A moving test picture, long enough to play and short enough to commit. */
const picture = (seconds: number, rate = 25) => [
  "-f",
  "lavfi",
  "-i",
  `testsrc2=size=160x90:rate=${rate}:duration=${seconds}`,
];

/** A tone at the sample rate that Opus and AAC both take without resampling. */
const tone = (hertz: number, seconds: number) => [
  "-f",
  "lavfi",
  "-i",
  `sine=frequency=${hertz}:sample_rate=48000:duration=${seconds}`,
];

/** The picture of the short clips. */
const PICTURE = picture(2);

/** The sound of the short clips. */
const TONE = tone(440, 2);

/** A keyframe every second, so that a seek lands close to its target. */
const keyframes = (rate = 25) => ["-g", `${rate}`, "-keyint_min", `${rate}`];

/** H.264, which every target browser plays. */
const H264 = ["-c:v", "libx264", ...VIDEO];

/** Keeps x264 from adding keyframes of its own between the regular ones. */
const h264Keyframes = (rate?: number) => [
  ...keyframes(rate),
  ...["-sc_threshold", "0"],
];

/** VP9, the picture of a WebM. */
const VP9 = [
  ...["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "40", "-row-mt", "0"],
  ...VIDEO,
];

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

/** Opus, the usual sound of a WebM. */
const OPUS = ["-c:a", "libopus", "-b:a", "48k", "-flags:a", "+bitexact"];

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

/** Frames per second of the clips with two Audio tracks, few to stay small. */
const TWO_TRACK_RATE = 10;

/**
 * Four seconds, so that a test can switch in the middle, with two Audio tracks
 * told apart by their tones: the first 440 Hz, the second 1760 Hz.
 */
const TWO_TONES = [
  ...picture(4, TWO_TRACK_RATE),
  ...tone(440, 4),
  ...tone(1760, 4),
  ...["-map", "0:v", "-map", "1:a", "-map", "2:a"],
];

/**
 * The first Audio track is Russian and has a title, the second is English and
 * has none, so that both kinds of name are in one file.
 */
const AUDIO_LABELS = [
  ...["-metadata:s:a:0", "language=rus", "-metadata:s:a:0", "title=Dub"],
  ...["-metadata:s:a:1", "language=eng"],
];

/**
 * Marks the second Audio track as default, on purpose not the first: a test can
 * then tell the default mark from the order in the file. In an MP4 the mark is
 * the "enabled" flag of the track.
 */
const SECOND_DEFAULT = [
  ...["-disposition:a:0", "0"],
  ...["-disposition:a:1", "default"],
];

/**
 * Marks the first Audio track as default: here it is the one that the browser
 * cannot play.
 */
const FIRST_DEFAULT = [
  ...["-disposition:a:0", "default"],
  ...["-disposition:a:1", "0"],
];

/** Lowers the bitrate, so that two tracks of sound stay small to commit. */
const TWO_TRACK_BITRATE = ["-b:a", "32k"];

/** The two tones with an H.264 picture. */
const H264_TWO_TONES = [
  ...TWO_TONES,
  ...H264,
  ...h264Keyframes(TWO_TRACK_RATE),
];

/** Both Audio tracks in AAC. */
const TWO_AAC = [...AAC, ...TWO_TRACK_BITRATE];

/** How each fixture is made, in an order that lets one build on an earlier. */
const recipes: Record<string, (path: string) => void> = {
  "h264-aac.mp4": (path) =>
    ffmpeg([...PICTURE, ...TONE, ...H264, ...AAC, ...FASTSTART], path),
  "vp9-opus.webm": (path) =>
    ffmpeg([...PICTURE, ...TONE, ...VP9, ...OPUS], path),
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
        ...h264Keyframes(),
        ...FASTSTART,
      ],
      path,
    ),
  "two-audio.mp4": (path) =>
    ffmpeg(
      [
        ...H264_TWO_TONES,
        ...TWO_AAC,
        ...AUDIO_LABELS,
        ...SECOND_DEFAULT,
        ...FASTSTART,
      ],
      path,
    ),
  "two-audio.mkv": (path) =>
    ffmpeg(
      [...H264_TWO_TONES, ...TWO_AAC, ...AUDIO_LABELS, ...SECOND_DEFAULT],
      path,
    ),
  "two-audio.webm": (path) =>
    ffmpeg(
      [
        ...TWO_TONES,
        ...VP9,
        ...keyframes(TWO_TRACK_RATE),
        ...OPUS,
        ...TWO_TRACK_BITRATE,
        ...AUDIO_LABELS,
        ...SECOND_DEFAULT,
      ],
      path,
    ),
  // AC-3, which the browser cannot decode, in front of a track that it can.
  "ac3-audio.mkv": (path) =>
    ffmpeg(
      [
        ...H264_TWO_TONES,
        ...TWO_AAC,
        ...["-c:a:0", "ac3"],
        ...AUDIO_LABELS,
        ...FIRST_DEFAULT,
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
// not.
if (import.meta.main) {
  writeVideoFixtures(
    fileURLToPath(new URL("../tests/fixtures/video/", import.meta.url)),
  );
}
