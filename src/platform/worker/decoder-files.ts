// The files of the decoder of old video formats, Quinoa's build of libav.js
// (ADR 0005). The build emits them as they are, with a hash in the name, so that
// they keep their licence headers and a new version has new addresses.
import libraryUrl from "./conversion/libav/libav-6.11.9.0.2-quinoa.mjs?url";
import factoryUrl from "./conversion/libav/libav-6.11.9.0.2-quinoa.wasm.mjs?url";
import wasmUrl from "./conversion/libav/libav-6.11.9.0.2-quinoa.wasm.wasm?url";

/**
 * The addresses of the three files, all of which a Conversion needs: the entry
 * module, the loader of the WASM module and the module itself. The Workers load what
 * is listed here, so that it is what the device keeps.
 */
export const DECODER_FILES: readonly [
  library: string,
  factory: string,
  wasm: string,
] = [libraryUrl, factoryUrl, wasmUrl];
