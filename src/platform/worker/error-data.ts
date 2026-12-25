// Errors on their way from the Worker to the page. A copied Error would lose its
// class, its name or its cause, depending on the browser, so it goes as data.
import {
  ImportFailure,
  type ImportFailureReason,
} from "../../core/dictionaries/dictionary-importer.ts";

/** An error as plain data. */
export interface ErrorData {
  /** Only an ImportFailure has one, which makes it one again. */
  readonly reason?: ImportFailureReason;
  /** The name an ImportFailure has of its dictionary, if it has one. */
  readonly dictionaryName?: string;
  readonly name: string;
  readonly message: string;
  readonly stack?: string;
  readonly cause?: ErrorData;
}

/** What to send of anything that was thrown. */
export function toErrorData(thrown: unknown): ErrorData {
  if (!(thrown instanceof Error)) {
    return { name: "Error", message: String(thrown) };
  }
  const { name, message, stack, cause } = thrown;
  return {
    name,
    message,
    ...(stack !== undefined && { stack }),
    ...(cause !== undefined && { cause: toErrorData(cause) }),
    ...(thrown instanceof ImportFailure && {
      reason: thrown.reason,
      ...(thrown.dictionaryName !== undefined && {
        dictionaryName: thrown.dictionaryName,
      }),
    }),
  };
}

/**
 * An error with the name, message, stack and causes of the sent one, and the
 * dictionary's name when that had one.
 */
export function fromErrorData(data: ErrorData): Error {
  const { reason, dictionaryName, name, message, stack } = data;
  const options = data.cause && { cause: fromErrorData(data.cause) };
  const error = reason
    ? new ImportFailure(reason, message, options)
    : new Error(message, options);
  // The message of an ImportFailure has its beginning already. Without a stack
  // the page's own one would point to the wrong place.
  return Object.assign(error, {
    name,
    message,
    stack,
    ...(dictionaryName !== undefined && { dictionaryName }),
  });
}
