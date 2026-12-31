// How MP4 and QuickTime files tell the language of an Audio track.
import { canonicalLanguage } from "../language.ts";

/**
 * The languages of the codes of the old Macintosh, which QuickTime files can have
 * instead of letters: those from 0 on and those from 128 on. No language has one
 * of the codes between them.
 */
const MACINTOSH: ReadonlyMap<number, string> = new Map(
  (
    [
      [
        0,
        `eng fre ger ita dut swe spa dan por nor heb jpn ara fin gre ice mlt tur
         hrv chi urd hin tha kor lit pol hun est lav smi fao per rus chi dut gle
         alb rum cze slo slv yid srp mac bul ukr bel uzb kaz aze aze arm geo rum
         kir tgk tuk mon mon pus kur kas snd tib nep san mar ben asm guj pan ori
         mal kan tam tel sin bur khm lao vie ind tgl may may amh tir orm som swa
         kin run nya mlg epo`,
      ],
      [
        128,
        `wel baq cat lat que grn aym tat uig dzo jav sun glg afr bre iku gla glv
         gle ton grc kal aze nno`,
      ],
    ] as const
  ).flatMap(([first, languages]) =>
    languages
      .split(/\s+/)
      .map((language, index) => [first + index, language] as const),
  ),
);

/** The smallest number that stands for letters. */
const FIRST_OF_LETTERS = 0x400;

/** The language that the number in an `mdhd` box stands for; null for none. */
export function languageOfCode(code: number): string | null {
  if (code < FIRST_OF_LETTERS) {
    return canonicalLanguage(MACINTOSH.get(code) ?? null);
  }
  // Three letters of ISO 639-2 of 5 bits each, which start before "a".
  const letters = [code >> 10, code >> 5, code].map(
    (letter) => (letter & 0x1f) + 0x60,
  );
  return canonicalLanguage(String.fromCharCode(...letters));
}
