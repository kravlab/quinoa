// The apostrophes and hyphens of DICT-10, which Word splitting (POP-1) and the
// keys of dictionaries share. Each is the text of a regular-expression class.

/**
 * The apostrophes of DICT-10: apostrophe, right and left single quotation
 * marks, acute accent, grave accent, prime, fullwidth apostrophe. The eighth,
 * U+02BC, is a letter and so part of a Word without being listed; see
 * `LETTER_APOSTROPHE`.
 */
export const APOSTROPHES = String.raw`\u0027\u2019\u2018\u00b4\u0060\u2032\uff07`;
/**
 * The modifier letter apostrophe, the eighth apostrophe of DICT-10. Apart from
 * `APOSTROPHES` because only a key maps it to the plain apostrophe.
 */
export const LETTER_APOSTROPHE = String.raw`\u02bc`;
/**
 * The hyphens of DICT-10: hyphen-minus, hyphen, non-breaking hyphen, figure
 * dash, en dash, minus sign, small and fullwidth hyphen-minus. Not the em dash.
 */
export const HYPHENS = String.raw`\u002d\u2010\u2011\u2012\u2013\u2212\ufe63\uff0d`;
