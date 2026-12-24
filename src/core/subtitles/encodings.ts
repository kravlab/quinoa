// The accepted Subtitle encodings: every encoding of the WHATWG Encoding
// Standard but `replacement` and `x-user-defined` (SUB-1).

/**
 * The encodings in the groups the Encoding item lists, both in the order it
 * lists them in (SUB-39). `script` identifies a group; its name is a UI string.
 */
export const ENCODING_GROUPS = [
  { script: "unicode", encodings: ["UTF-8", "UTF-16LE", "UTF-16BE"] },
  {
    script: "western-european",
    encodings: ["windows-1252", "ISO-8859-15", "macintosh"],
  },
  { script: "central-european", encodings: ["windows-1250", "ISO-8859-2"] },
  {
    script: "cyrillic",
    encodings: [
      "windows-1251",
      "KOI8-R",
      "KOI8-U",
      "ISO-8859-5",
      "IBM866",
      "x-mac-cyrillic",
    ],
  },
  { script: "greek", encodings: ["windows-1253", "ISO-8859-7"] },
  { script: "chinese-simplified", encodings: ["GBK", "gb18030"] },
  { script: "chinese-traditional", encodings: ["Big5"] },
  { script: "japanese", encodings: ["Shift_JIS", "EUC-JP", "ISO-2022-JP"] },
  { script: "korean", encodings: ["EUC-KR"] },
  { script: "arabic", encodings: ["windows-1256", "ISO-8859-6"] },
  {
    script: "baltic",
    encodings: ["windows-1257", "ISO-8859-13", "ISO-8859-4"],
  },
  { script: "celtic", encodings: ["ISO-8859-14"] },
  {
    script: "hebrew",
    encodings: ["windows-1255", "ISO-8859-8-I", "ISO-8859-8"],
  },
  { script: "nordic", encodings: ["ISO-8859-10"] },
  { script: "romanian", encodings: ["ISO-8859-16"] },
  { script: "south-european", encodings: ["ISO-8859-3"] },
  { script: "thai", encodings: ["windows-874"] },
  { script: "turkish", encodings: ["windows-1254"] },
  { script: "vietnamese", encodings: ["windows-1258"] },
] as const;

/** The group of encodings of one script. */
export type EncodingScript = (typeof ENCODING_GROUPS)[number]["script"];

/** The name of an accepted encoding, as the Encoding item shows it. */
export type Encoding = (typeof ENCODING_GROUPS)[number]["encodings"][number];

/** The names by their lower-case form. */
const BY_NAME = new Map<string, Encoding>(
  ENCODING_GROUPS.flatMap(
    ({ encodings }): readonly Encoding[] => encodings,
  ).map((name) => [name.toLowerCase(), name]),
);

/**
 * The accepted encoding of this name, written in any case; null when there is
 * none. Other labels of an encoding are not names.
 */
export function findEncoding(name: string): Encoding | null {
  return BY_NAME.get(name.toLowerCase()) ?? null;
}
