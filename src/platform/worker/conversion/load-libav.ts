// Loads the built files of libav.js in a Worker.
import { DECODER_FILES } from "../decoder-files.ts";
import type { LibAv } from "./libav.ts";

/** What the entry file of the build exports. */
interface Library {
  readonly default: {
    LibAV(options: {
      noworker: true;
      toImport: string;
      wasmurl: string;
    }): Promise<LibAv>;
  };
}

/**
 * Loads a libav.js that runs in this very Worker. Its files are loaded as they were
 * built, so that they keep their licence headers, and not bundled.
 */
export async function loadLibAv(): Promise<LibAv> {
  const [libraryUrl, factoryUrl, wasmUrl] = DECODER_FILES;
  const library = (await import(/* @vite-ignore */ libraryUrl)) as Library;
  const libav = await library.default.LibAV({
    noworker: true,
    toImport: factoryUrl,
    wasmurl: wasmUrl,
  });
  await libav.av_log_set_level(libav.AV_LOG_FATAL);
  return libav;
}
