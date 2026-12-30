// The committed SRT fixtures (QA-22) as the bytes of a file.
import { findEncoding, type Encoding } from "../../core/subtitles/encodings.ts";

/** Where the page can load each fixture from; by path, so none is left out. */
const urls = import.meta.glob<string>("../../../tests/fixtures/srt/*.srt", {
  query: "?url",
  import: "default",
  eager: true,
});

/** One fixture, with what its name says about it. */
export interface SrtFile {
  /** `<language>.<length>.<encoding>[-bom].srt` */
  readonly name: string;
  readonly language: string;
  readonly length: string;
  /** In lower case, as the name writes it. */
  readonly encoding: string;
  /** Whether it starts with a byte order mark. */
  readonly bom: boolean;
  /** The content of the file. */
  bytes(): Promise<Uint8Array>;
  /** The text the file was written from. */
  sourceText(): Promise<string>;
}

/** Loads the fixture at `url`. */
async function load(url: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

/** The fixture of this name. */
function bytesOf(name: string): Promise<Uint8Array> {
  const [, url] =
    Object.entries(urls).find(([path]) => path.endsWith(`/${name}`)) ?? [];
  if (url === undefined) throw new Error(`There is no fixture ${name}.`);
  return load(url);
}

/** Every fixture there is, sorted by name. */
export const srtFixtures: readonly SrtFile[] = Object.keys(urls)
  .map((path) => path.slice(path.lastIndexOf("/") + 1))
  .sort()
  .map((name) => {
    const [language = "", length = "", last = ""] = name.split(".");
    const bom = last.endsWith("-bom");
    return {
      name,
      language,
      length,
      encoding: bom ? last.slice(0, -"-bom".length) : last,
      bom,
      bytes: () => bytesOf(name),
      // The UTF-8 fixture of the same language and length holds the text.
      sourceText: async () =>
        new TextDecoder().decode(
          await bytesOf(`${language}.${length}.utf-8.srt`),
        ),
    };
  });

/** The accepted encoding that a fixture is written in. */
export function encodingOf({ name, encoding }: SrtFile): Encoding {
  const found = findEncoding(encoding);
  if (!found) throw new Error(`${name} is in no accepted encoding.`);
  return found;
}
