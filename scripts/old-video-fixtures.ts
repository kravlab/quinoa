// The clips of the old containers and codecs, which Quinoa converts while it
// plays them (D23, D29). Every codec is in at least one clip, and every clip has
// one Audio track, so that its codec is the one heard when the file opens.
//
// Not covered by any clip, as ffmpeg has no encoder for them: msmpeg4v1, Intel
// H.263, WMA Pro, WMA Lossless and WMA Voice. Nor are packed B-frames of MPEG-4
// in AVI, which ffmpeg cannot write. WMV 3 and VC-1 are not in the decoder.
import {
  AAC,
  ffmpeg,
  H264,
  h264Keyframes,
  keyframes,
  picture,
  PICTURE,
  type Recipes,
  tone,
  TONE,
  VIDEO,
  writeRecipes,
} from "./ffmpeg-fixtures.ts";

/** The arguments that encode the sound in `codec`, the same on every run. */
const sound = (codec: string) => ["-c:a", codec, "-flags:a", "+bitexact"];

/**
 * The arguments that encode the picture in `codec`, with regular keyframes and
 * half of ffmpeg's usual bitrate, to stay small to commit.
 */
const video = (codec: string) => [
  ...["-c:v", codec, "-b:v", "100k"],
  ...VIDEO,
  ...keyframes(),
];

/** MPEG-2, the picture of a DVD. */
const MPEG2 = video("mpeg2video");

/** MPEG-4 Part 2 under a tag, by which players tell Xvid from DivX. */
const mpeg4 = (tag: string) => [...video("mpeg4"), "-vtag", tag];

/** Motion JPEG, whose samples have the full range of JPEG. */
const MJPEG = [...video("mjpeg"), "-pix_fmt", "yuvj420p"];

/** A clip of the short picture and tone in these codecs. */
const clip =
  (pictureArgs: string[], soundArgs: string[], ...more: string[]) =>
  (path: string) =>
    ffmpeg([...PICTURE, ...TONE, ...pictureArgs, ...soundArgs, ...more], path);

/**
 * A clip of the tone and of the picture at the usual size of phones, as H.263
 * takes a few sizes only.
 */
const phone = (pictureArgs: string[], soundArgs: string[]) => (path: string) =>
  ffmpeg(
    [...picture(2, 25, "176x144"), ...TONE, ...pictureArgs, ...soundArgs],
    path,
  );

/** The tone of each channel of 5.1, in the order FL, FR, FC, LFE, BL, BR. */
const SURROUND_TONES = [300, 500, 700, 60, 900, 1100];

/**
 * A white bar on black that moves 16 pixels from field to field, woven from 50
 * fields per second into 25 frames, the upper field first: a picture that is not
 * deinterlaced shows a comb at both edges of the bar. The pixels are 64:45, so
 * the picture of 720x576 is meant to be shown as 16:9. The LFE tone is low, as
 * that channel of AC-3 holds nothing higher.
 */
function interlacedSurround(path: string): void {
  const field = (color: string, width: number) => [
    "-f",
    "lavfi",
    "-i",
    `color=c=${color}:size=${width}x576:rate=50:duration=2`,
  ];
  const tones = SURROUND_TONES.map((_, index) => `[${index + 2}:a]`).join("");
  ffmpeg(
    [
      ...field("black", 720),
      ...field("white", 80),
      ...SURROUND_TONES.flatMap((hertz) => tone(hertz, 2)),
      "-filter_complex",
      [
        "[0:v][1:v]overlay=x='mod(n*16,640)':y=0," +
          "tinterlace=interleave_top,setsar=64/45[v]",
        // Each input is mono, which join would otherwise put in the centre.
        `${tones}join=inputs=6:channel_layout=5.1:` +
          "map=0.0-FL|1.0-FR|2.0-FC|3.0-LFE|4.0-BL|5.0-BR[a]",
      ].join(";"),
      ...["-map", "[v]", "-map", "[a]"],
      ...MPEG2,
      ...["-flags:v", "+bitexact+ilme+ildct", "-field_order", "tt"],
      ...["-top", "1"],
      ...sound("ac3"),
      ...["-b:a", "128k"],
    ],
    path,
  );
}

/** The picture of the clock clip in each of its seconds, from the first on. */
const CLOCK_COLOURS = [
  ...["red", "lime", "blue", "yellow"],
  ...["magenta", "cyan", "white", "black"],
];

/**
 * Eight seconds that tell their time, for seeking and for picture and sound in
 * step: one solid colour per second, and a tone of 440 Hz that becomes 1760 Hz
 * at 4 s.
 */
function clock(path: string): void {
  const colours = CLOCK_COLOURS.map(
    (colour, second) =>
      `drawbox=color=${colour}:t=fill:enable='eq(floor(t)\\,${second})'`,
  ).join(",");
  ffmpeg(
    [
      ...["-f", "lavfi", "-i", "color=c=black:size=160x90:rate=25:duration=8"],
      ...tone(440, 4),
      ...tone(1760, 4),
      "-filter_complex",
      `[0:v]${colours}[v];[1:a][2:a]concat=n=2:v=0:a=1[a]`,
      ...["-map", "[v]", "-map", "[a]"],
      ...mpeg4("XVID"),
      ...sound("libmp3lame"),
      ...["-b:a", "32k"],
      // Else the delay of the MP3 encoder puts a hole after the first picture,
      // and every later one comes a frame late.
      ...["-avoid_negative_ts", "disabled"],
    ],
    path,
  );
}

/** H.264 with B-frames and AAC, which a browser decodes: only repackaged. */
const REPACKAGED = clip([...H264, ...h264Keyframes(), "-bf", "2"], AAC);

/** How each clip is made, by its name. */
const recipes: Recipes = {
  "mpeg1-mp2.mpg": clip(video("mpeg1video"), sound("mp2"), "-b:a", "64k"),
  "mpeg2-lpcm.vob": clip(MPEG2, sound("pcm_dvd")),
  "interlaced-ac3-51.vob": interlacedSurround,
  "mpeg2-lpcm.m2ts": clip(
    MPEG2,
    sound("pcm_bluray"),
    ...["-mpegts_m2ts_mode", "1"],
  ),
  "mpeg2-dts.ts": clip(
    MPEG2,
    [...sound("dca"), "-strict", "-2"],
    // The encoder refuses a lower bitrate here.
    ...["-b:a", "192k"],
  ),
  "clock-xvid-mp3.avi": clock,
  // ffmpeg knows no container by this name: a DivX file is an AVI.
  "mpeg4-pcm.divx": clip(
    mpeg4("DX50"),
    sound("pcm_s16le"),
    ...["-ar", "8000", "-f", "avi"],
  ),
  "msmpeg4v2-adpcm-ms.avi": clip(video("msmpeg4v2"), sound("adpcm_ms")),
  "msmpeg4v3-adpcm-ima.avi": clip(video("msmpeg4"), sound("adpcm_ima_wav")),
  "mjpeg-pcm-u8.avi": clip(MJPEG, sound("pcm_u8"), "-q:v", "15", "-ar", "8000"),
  // The Flash sound takes 44.1, 22.05 or 11.025 kHz only.
  "flv1-adpcm.flv": clip(video("flv"), sound("adpcm_swf"), "-ar", "22050"),
  "h263-aac.3gp": phone(video("h263"), AAC),
  // H.263+ is read as H.263, whose decoder takes both. The AAC is of the Main
  // profile, which Chrome does not decode, so that it is converted.
  "h263p-aac-main.mkv": phone(video("h263p"), [
    ...AAC,
    "-profile:a",
    "aac_main",
  ]),
  "mpeg4-eac3.mp4": clip(mpeg4("mp4v"), sound("eac3")),
  "mpeg4-adpcm-ima-qt.mov": clip(mpeg4("mp4v"), sound("adpcm_ima_qt")),
  "mpeg4-adpcm-yamaha.avi": clip(mpeg4("XVID"), sound("adpcm_yamaha")),
  // Not in AVI, where ffmpeg writes wrong times for G.726.
  "mpeg4-adpcm-g726.mkv": clip(
    mpeg4("FMP4"),
    sound("g726"),
    ...["-ar", "8000", "-b:a", "32k"],
  ),
  // PCM of 16 bits and more is large, so it has few samples.
  "mpeg4-pcm-s16be.mov": clip(
    mpeg4("mp4v"),
    sound("pcm_s16be"),
    ...["-ar", "8000"],
  ),
  "mpeg4-pcm-s24le.mkv": clip(
    mpeg4("FMP4"),
    sound("pcm_s24le"),
    ...["-ar", "8000"],
  ),
  "mpeg4-pcm-s32le.avi": clip(
    mpeg4("XVID"),
    sound("pcm_s32le"),
    ...["-ar", "8000"],
  ),
  "mpeg4-pcm-f32le.avi": clip(
    mpeg4("XVID"),
    sound("pcm_f32le"),
    ...["-ar", "8000"],
  ),
  // The sounds of telephones have 8 kHz, as G.726 above.
  "mpeg4-pcm-alaw.avi": clip(
    mpeg4("XVID"),
    sound("pcm_alaw"),
    ...["-ar", "8000"],
  ),
  "mpeg4-pcm-mulaw.avi": clip(
    mpeg4("XVID"),
    sound("pcm_mulaw"),
    ...["-ar", "8000"],
  ),
  "mpeg4-truehd.mkv": clip(mpeg4("FMP4"), [
    ...sound("truehd"),
    "-strict",
    "-2",
  ]),
  "mpeg2-mlp.mkv": clip(MPEG2, [...sound("mlp"), "-strict", "-2"]),
  // Ogg holds none of the old sounds; this one the browser plays.
  "theora-vorbis.ogv": clip(video("libtheora"), sound("libvorbis")),
  "wmv1-wmav1.wmv": clip(video("wmv1"), sound("wmav1")),
  "wmv2-wmav2.asf": clip(video("wmv2"), sound("wmav2")),
  "h264-ac3.mkv": clip([...H264, ...h264Keyframes()], sound("ac3")),
  "h264-aac.ts": REPACKAGED,
  "h264-aac.flv": REPACKAGED,
  // The sound of some DVB recordings: AAC in LATM, not in ADTS as above.
  "mpeg2-aac-latm.ts": clip(MPEG2, AAC, "-mpegts_flags", "latm"),
};

/** The files of the directory of old formats, so that a test can check them. */
export const oldVideoFixtureNames: string[] = Object.keys(recipes);

/** Writes every clip of the old formats into `directory`. */
export function writeOldVideoFixtures(directory: string): void {
  writeRecipes(directory, recipes);
}
