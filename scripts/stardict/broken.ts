// The broken dictionaries, made by editing the bytes of good ones and never by
// the writer (QA-25). Each shows one way an import fails (DICT-8).

/** The new bytes of a file, or undefined to leave the file out. */
type Edit = (bytes: Buffer, suffix: string) => Buffer | undefined;

/** An edit of the `.ifo` alone, which leaves the set complete. */
function editIfo(from: RegExp, to: (match: string) => string): Edit {
  return (bytes, suffix) =>
    suffix === ".ifo"
      ? Buffer.from(bytes.toString("utf8").replace(from, to))
      : bytes;
}

/** Each broken dictionary: its name, the good one it is made of, the damage. */
const BROKEN: { name: string; of: string; edit: Edit }[] = [
  // An incomplete set: there is no .dict.
  {
    name: "missing-dict",
    of: "plain",
    edit: (bytes, suffix) => (suffix === ".dict" ? undefined : bytes),
  },
  // The .idx ends inside its last record.
  {
    name: "truncated-idx",
    of: "plain",
    edit: (bytes, suffix) =>
      suffix === ".idx" ? bytes.subarray(0, -5) : bytes,
  },
  // The .ifo counts one entry more than the .idx has.
  {
    name: "wrong-wordcount",
    of: "plain",
    edit: editIfo(/(?<=\nwordcount=)\d+/, (count) => `${Number(count) + 1}`),
  },
  // The .dict.dz ends inside its packed data.
  {
    name: "truncated-dictzip",
    of: "compressed",
    edit: (bytes, suffix) =>
      suffix === ".dict.dz" ? bytes.subarray(0, bytes.length >> 1) : bytes,
  },
  // A version that is neither 2.4.2 nor 3.0.0 (DICT-27).
  {
    name: "unsupported-version",
    of: "plain",
    edit: editIfo(/(?<=\nversion=)[\d.]+/, () => "2.4.1"),
  },
];

/** The files of the broken dictionaries, made of those in `good`. */
export function brokenFiles(good: Map<string, Buffer>): Map<string, Buffer> {
  const broken = new Map<string, Buffer>();
  for (const { name, of, edit } of BROKEN) {
    for (const [file, bytes] of good) {
      if (!file.startsWith(`${of}.`)) continue;
      const suffix = file.slice(of.length);
      const edited = edit(bytes, suffix);
      if (edited) broken.set(`${name}${suffix}`, edited);
    }
  }
  return broken;
}
