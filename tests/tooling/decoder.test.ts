// The committed decoder: Quinoa's own build of libav.js, its corresponding
// source and the licence texts (ADR 0005, LGPL 2.1).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import { DECODER_SOURCE_FILES } from "../../src/ui/shared/settings/licence-files.ts";
import { root } from "./fixture-tree.ts";

/** The directory the site serves as the source of exactly this build. */
const sources = join(root, "public/decoder-source");

/** Where the built files of the decoder are committed. */
const built = join(root, "src/platform/worker/conversion/libav");

/** The name that the three built files share. */
const name = "libav-6.11.9.0.2-quinoa";

/** Reads one file of the corresponding source as text. */
function source(file: string): string {
  return readFileSync(join(sources, file), "utf8");
}

describe("the source archives of the decoder", () => {
  it("have the checksums that build.sh pins", () => {
    const pinned = Object.fromEntries(
      [...source("build.sh").matchAll(/^([0-9a-f]{64}) {2}(\S+)$/gm)].map(
        ([, sum, file]) => [file, sum],
      ),
    );

    const committed = Object.fromEntries(
      readdirSync(sources)
        .filter((file) => /\.tar\.(gz|xz)$/.test(file))
        .map((file) => [
          file,
          createHash("sha256")
            .update(readFileSync(join(sources, file)))
            .digest("hex"),
        ]),
    );

    expect(Object.keys(pinned).sort()).toEqual([
      "emfiberthreads-1.3.tar.gz",
      "ffmpeg-9.0.2.tar.xz",
      "libav.js-6.11.9.0.2.tar.xz",
    ]);
    expect(committed).toEqual(pinned);
  });

  it("are all linked from About, with the rest of the source", () => {
    expect([...DECODER_SOURCE_FILES].sort()).toEqual(
      readdirSync(sources).sort(),
    );
  });
});

describe("the configuration fragments of the decoder", () => {
  // VC-1 and WMV 3 are left out for their patents (ADR 0005); GPL and nonfree
  // parts of FFmpeg would change its licence.
  it("hold no VC-1, WMV 3, GPL or nonfree item", () => {
    const fragments: string[] = JSON.parse(source("fragments.json"));

    expect(fragments).toContain("decoder-wmv2");
    expect(
      fragments.filter((item) => /vc1|wmv3|gpl|nonfree/i.test(item)),
    ).toEqual([]);
  });
});

describe("the built files of the decoder", () => {
  it("are the frontend, the loader and the WASM module", () => {
    // Type declarations may stand beside them.
    const files = readdirSync(built).filter((file) =>
      /\.(mjs|wasm)$/.test(file),
    );

    expect(files.sort()).toEqual([
      `${name}.mjs`,
      `${name}.wasm.mjs`,
      `${name}.wasm.wasm`,
    ]);
  });

  // libav.js puts the header on the loader; the other two files carry none.
  it("keep the licence header with the LGPL on the loader", () => {
    const loader = readFileSync(join(built, `${name}.wasm.mjs`), "utf8");
    const header = loader.slice(0, loader.indexOf("*/"));

    expect(header).toMatch(/^\/\*!\n \* libav\.js/);
    expect(header).toContain("Copyright (c) 2000-2024 Fabrice Bellard");
    expect(header).toContain("GNU LESSER GENERAL PUBLIC LICENSE");
    expect(header).toContain("Version 2.1, February 1999");
    expect(header).toContain("Independent JPEG Group's software");
    expect(header).toContain("emscripten and musl:");
  });
});

/** A stream as the demuxer of libav.js describes it. */
interface Stream {
  index: number;
  codec_type: number;
  codec_id: number;
  codecpar: number;
}

/** The parts of libav.js that the test calls. */
interface Decoder {
  avcodec_find_decoder_by_name(name: string): Promise<number>;
  av_find_input_format(name: string): Promise<number>;
  AVMEDIA_TYPE_AUDIO: number;
  writeFile(name: string, content: Uint8Array): Promise<unknown>;
  ff_init_demuxer_file(name: string): Promise<[number, Stream[]]>;
  ff_init_decoder(
    codec: number,
    codecpar: number,
  ): Promise<[number, number, number, number]>;
  ff_read_frame_multi(
    context: number,
    packet: number,
  ): Promise<[number, Record<number, unknown[]>]>;
  ff_decode_multi(
    context: number,
    packet: number,
    frame: number,
    packets: unknown[],
    end: boolean,
  ): Promise<{ nb_samples: number }[]>;
}

/** Starts the built decoder in this process: libav.js runs in Node too. */
async function startDecoder(): Promise<Decoder> {
  const frontend = pathToFileURL(join(built, `${name}.mjs`)).href;
  const { default: libav } = await import(/* @vite-ignore */ frontend);
  return libav.LibAV({ noworker: true, base: pathToFileURL(built).href });
}

/** The names among `names` that `find` knows (`present`) or not. */
async function known(
  names: string[],
  find: (name: string) => Promise<number>,
  present: boolean,
): Promise<string[]> {
  const found = await Promise.all(names.map(find));
  return names.filter((_, index) => (found[index] !== 0) === present);
}

describe("the built WASM module of the decoder", () => {
  it("decodes every codec that Quinoa promises", async () => {
    const decoder = await startDecoder();
    // FFmpeg's names: "msmpeg4" is version 3, "dca" is DTS and "g726" is the
    // ADPCM of G.726.
    const promised = `
      mpeg1video mpeg2video mpeg4 msmpeg4v1 msmpeg4v2 msmpeg4 h263 h263i flv
      theora wmv1 wmv2 mjpeg
      ac3 eac3 dca truehd mlp mp2 mp3 aac aac_latm
      wmav1 wmav2 wmapro wmalossless wmavoice
      pcm_dvd pcm_bluray pcm_s16le pcm_s16be pcm_u8 pcm_s24le pcm_s32le
      pcm_f32le pcm_alaw pcm_mulaw
      adpcm_ms adpcm_ima_wav adpcm_ima_qt adpcm_swf adpcm_yamaha g726
    `
      .trim()
      .split(/\s+/);

    const missing = await known(
      promised,
      (codec) => decoder.avcodec_find_decoder_by_name(codec),
      false,
    );

    expect(missing).toEqual([]);
  });

  // The containers, and the raw streams by which FFmpeg tells what a VOB holds.
  it("reads every container and stream that Quinoa promises", async () => {
    const decoder = await startDecoder();
    // "mpeg" is MPEG-PS.
    const promised = `
      avi mpeg mpegts flv asf matroska mov ogg
      mpegvideo ac3 eac3 dts truehd mp3 m4v h264 hevc aac
    `
      .trim()
      .split(/\s+/);

    const missing = await known(
      promised,
      (format) => decoder.av_find_input_format(format),
      false,
    );

    expect(missing).toEqual([]);
  });

  // The sound of some DVB recordings. Its frames do not follow the packets of
  // MPEG-TS, so it needs a parser too, which only decoding shows.
  it("decodes the AAC in LATM of a .ts", async () => {
    const decoder = await startDecoder();
    const clip = join(root, "tests/fixtures/video/old/mpeg2-aac-latm.ts");
    await decoder.writeFile("latm.ts", new Uint8Array(readFileSync(clip)));
    const [demuxer, streams] = await decoder.ff_init_demuxer_file("latm.ts");
    const sound = streams.find(
      (stream) => stream.codec_type === decoder.AVMEDIA_TYPE_AUDIO,
    )!;
    const [, context, packet, frame] = await decoder.ff_init_decoder(
      sound.codec_id,
      sound.codecpar,
    );

    const [, packets] = await decoder.ff_read_frame_multi(demuxer, packet);
    const frames = await decoder.ff_decode_multi(
      context,
      packet,
      frame,
      packets[sound.index]!,
      true,
    );

    // The clip holds two seconds of a tone at 48000 samples per second.
    const samples = frames.reduce((sum, { nb_samples }) => sum + nb_samples, 0);
    expect(samples).toBeGreaterThanOrEqual(96_000);
    expect(samples).toBeLessThan(100_000);
  });

  it("holds no decoder of VC-1 or WMV 3", async () => {
    const decoder = await startDecoder();

    const included = await known(
      ["vc1", "vc1image", "wmv3", "wmv3image"],
      (codec) => decoder.avcodec_find_decoder_by_name(codec),
      true,
    );

    expect(included).toEqual([]);
  });
});

/** The licence texts that the app shows, also offline. */
const licences = join(root, "public/licenses");

describe("the licence files of the decoder", () => {
  // The repository holds no copy of the text: the site takes it from the
  // FFmpeg archive, so the archive must have it.
  it("come with the full text of the LGPL 2.1 in the FFmpeg archive", () => {
    const text = execFileSync(
      "tar",
      [
        "-xOf",
        join(sources, "ffmpeg-9.0.2.tar.xz"),
        "ffmpeg-9.0.2/COPYING.LGPLv2.1",
      ],
      { encoding: "utf8" },
    );

    expect(text).toContain("GNU LESSER GENERAL PUBLIC LICENSE");
    expect(text).toContain("Version 2.1, February 1999");
    expect(text).toContain("END OF TERMS AND CONDITIONS");
    expect(text).toContain("That's all there is to it!");
  });

  it("name every part that is compiled in", () => {
    // Without the line breaks and indentation of the file.
    const text = readFileSync(
      join(licences, "third-party.txt"),
      "utf8",
    ).replace(/\s+/g, " ");

    for (const words of [
      "This software uses libraries from the FFmpeg project under the LGPLv2.1",
      "Copyright (c) 2000-2024 Fabrice Bellard",
      "libav.js",
      "Yahweasel",
      "this software is based in part on the work of the Independent JPEG Group",
      "Emscripten authors",
      "Rich Felker",
      "emfiberthreads",
      "compiler-rt",
      "LLVM Exceptions",
    ]) {
      expect(text).toContain(words);
    }
  });
});
