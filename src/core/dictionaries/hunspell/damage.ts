// What the Hunspell reader throws when a file cannot be used (DICT-24).

/**
 * Hunspell itself would refuse the file, or its encoding is unknown. The message
 * says what is wrong and in which line; it only reaches the log.
 */
export class DamagedHunspell extends Error {
  /** Puts the file and the line in front of the problem. */
  constructor(file: ".aff" | ".dic", line: number, problem: string) {
    super(`Line ${line} of the ${file}: ${problem}`);
    this.name = "DamagedHunspell";
  }
}
