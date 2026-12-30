// The StarDict fixtures, which another writer made (QA-25), picked all at once:
// what expected.json states of the good ones and how each broken one fails.
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import { importTools } from "../../testing/import-tools.ts";
import { binary, readStarDict } from "../../testing/stardict-files.ts";
import { DamagedGzip, type UnpackGzip } from "../gzip.ts";
import { stardict } from "./stardict.ts";

/**
 * Every fixture as a data URL, which needs no server and no file system; the word
 * list they were made of is in a folder of its own.
 */
const urls = import.meta.glob<string>("../../../../tests/fixtures/stardict/*", {
  query: "?url&inline",
  import: "default",
  eager: true,
});

/** The content of a fixture. */
async function load(url: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

/** All fixtures as picked files, sorted by name. */
const files = await Promise.all(
  Object.entries(urls).map(
    async ([path, url]) =>
      new FakePickedFile(
        path.slice(path.lastIndexOf("/") + 1),
        await load(url),
      ),
  ),
);

const { dictionaries, others } = stardict.recognize(files);

/** The files of the dictionary with this base name. */
const filesOf = (name: string) =>
  dictionaries.find((one) => one.name === name)!.files;

/**
 * Real unpacking: the fake knows no blocks as zlib writes them. It holds the whole
 * input, which is enough for the fixtures.
 */
const unpackGzip: UnpackGzip = async function* (packed) {
  const parts: BlobPart[] = [];
  for await (const chunk of packed) parts.push(new Uint8Array(chunk));
  const unpacked = new Blob(parts)
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  try {
    yield new Uint8Array(await new Response(unpacked).arrayBuffer());
  } catch (cause) {
    throw new DamagedGzip({ cause });
  }
};

/** What expected.json states of one dictionary. */
interface Expected {
  readonly bookname: string;
  readonly entries: readonly {
    readonly headword: string;
    readonly synonyms: readonly string[];
    readonly types: string;
    readonly texts: readonly string[];
  }[];
}

const [, statement] = Object.entries(urls).find(([path]) =>
  path.endsWith("/expected.json"),
)!;
const expected = (await (await fetch(statement)).json()) as Record<
  string,
  Expected
>;

/** The entries in an order of their own: that of the .dict is another. */
const sorted = <T extends { readonly headword: string }>(
  entries: readonly T[],
) => entries.toSorted((a, b) => (a.headword < b.headword ? -1 : 1));

/** Reads a body, a binary literal, as a program that shows the article would. */
function textsOf(types: string, body: string): string[] {
  let rest = binary(body);
  /** Takes the next bytes off the rest. */
  const take = (length: number) => {
    const taken = rest.slice(0, length);
    rest = rest.slice(length);
    return taken;
  };
  return Array.from(types, (type, index) => {
    let field: Uint8Array;
    if (index === types.length - 1) {
      field = rest;
    } else if (type === type.toUpperCase()) {
      field = take(new DataView(take(4).buffer).getUint32(0));
    } else {
      field = take(rest.indexOf(0));
      take(1);
    }
    return new TextDecoder().decode(field);
  });
}

describe("the StarDict fixtures", () => {
  it("are told apart in one pick", () => {
    expect(
      dictionaries.map(({ name, complete }) => (complete ? name : `(${name})`)),
    ).toEqual([
      "compressed",
      "(missing-dict)",
      "plain",
      "shared",
      "truncated-dictzip",
      "truncated-idx",
      "typed",
      "unsupported-version",
      "wrong-wordcount",
    ]);
    expect(others.map(({ name }) => name)).toEqual(["expected.json"]);
  });

  it.each(["plain", "compressed", "typed", "shared"])(
    "give everything that %s holds, and count its bytes",
    async (name) => {
      const own = filesOf(name);
      let read = 0;
      const tools = importTools({
        unpackGzip,
        onRead: (bytes) => (read += bytes),
      });

      const articles = await readStarDict(own, tools);

      expect(
        sorted(articles).map(({ headword, synonyms, contentType, body }) => ({
          headword,
          synonyms,
          types: contentType,
          texts: textsOf(contentType, body),
        })),
      ).toEqual(sorted(expected[name]!.entries));
      expect(read).toBe(own.reduce((sum, { size }) => sum + size, 0));
      const opened = await stardict.open(own, tools);
      expect(opened.name).toBe(expected[name]!.bookname);
    },
  );

  it.each([
    { name: "missing-dict", reason: "incomplete" },
    { name: "truncated-idx", reason: "damaged" },
    { name: "wrong-wordcount", reason: "damaged" },
    { name: "truncated-dictzip", reason: "damaged" },
    { name: "unsupported-version", reason: "unsupported-version" },
  ])("fail with $name as $reason", async ({ name, reason }) => {
    await expect(
      readStarDict(filesOf(name), importTools({ unpackGzip })),
    ).rejects.toMatchObject({ name: "ImportFailure", reason });
  });
});
