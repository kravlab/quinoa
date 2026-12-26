// Errors on their way from the Worker to the page. A copied Error would lose its
// class, its name or its cause, depending on the browser, so it goes as data.
import {
  ImportFailure,
  type ImportFailureReason,
} from "../../core/dictionaries/dictionary-importer.ts";
import {
  LookupFailure,
  type LookupFailureReason,
} from "../../core/dictionaries/dictionary-store.ts";

/** What an error of a class that core knows has besides, by its class. */
type FailureData =
  | {
      readonly of: "import";
      readonly reason: ImportFailureReason;
      /** The name it has of its dictionary, if it has one. */
      readonly dictionaryName?: string;
    }
  | { readonly of: "lookup"; readonly reason: LookupFailureReason };

/** An error as plain data. */
export interface ErrorData {
  /** Makes it an ImportFailure or a LookupFailure again, if it was one. */
  readonly failure?: FailureData;
  readonly name: string;
  readonly message: string;
  readonly stack?: string;
  readonly cause?: ErrorData;
}

/** What only an ImportFailure or a LookupFailure has. */
function failureData(thrown: Error): FailureData | undefined {
  if (thrown instanceof ImportFailure) {
    const { reason, dictionaryName } = thrown;
    return {
      of: "import",
      reason,
      ...(dictionaryName !== undefined && { dictionaryName }),
    };
  }
  if (thrown instanceof LookupFailure) {
    return { of: "lookup", reason: thrown.reason };
  }
  return undefined;
}

/** What to send of anything that was thrown. */
export function toErrorData(thrown: unknown): ErrorData {
  if (!(thrown instanceof Error)) {
    return { name: "Error", message: String(thrown) };
  }
  const { name, message, stack, cause } = thrown;
  const failure = failureData(thrown);
  return {
    name,
    message,
    ...(stack !== undefined && { stack }),
    ...(cause !== undefined && { cause: toErrorData(cause) }),
    ...(failure && { failure }),
  };
}

/** A new error of the class that the sent one had, with this message. */
function errorOfClass(
  failure: FailureData | undefined,
  message: string,
  options?: ErrorOptions,
): Error {
  switch (failure?.of) {
    case "import": {
      const { reason, dictionaryName } = failure;
      const error = new ImportFailure(reason, message, options);
      return dictionaryName === undefined
        ? error
        : Object.assign(error, { dictionaryName });
    }
    case "lookup":
      return new LookupFailure(failure.reason, message, options);
    default:
      return new Error(message, options);
  }
}

/** An error with all that `toErrorData` has kept of the sent one. */
export function fromErrorData(data: ErrorData): Error {
  const { failure, name, message, stack } = data;
  const options = data.cause && { cause: fromErrorData(data.cause) };
  const error = errorOfClass(failure, message, options);
  // The message of a failure has its beginning already. Without a stack the
  // page's own one would point to the wrong place.
  return Object.assign(error, { name, message, stack });
}
