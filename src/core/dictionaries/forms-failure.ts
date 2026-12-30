// Why an imported dictionary has no generated forms although it should (DICT-24,
// DICT-29).

/**
 * The forms are far too many, what they come from is damaged, or it can no longer
 * be read.
 */
export type FormsFailureReason = "too-many-forms" | "damaged" | "unreadable";

/** An expected failure of the form-generation step; the import goes on. */
export class FormsFailure extends Error {
  readonly reason: FormsFailureReason;

  /** `detail` and `options.cause` only reach the log. */
  constructor(
    reason: FormsFailureReason,
    detail: string,
    options?: ErrorOptions,
  ) {
    super(`The dictionary has no word forms (${reason}): ${detail}`, options);
    this.name = "FormsFailure";
    this.reason = reason;
  }
}
