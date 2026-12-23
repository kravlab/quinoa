// The only environment globals core may use: the cancellation types that pass
// through its seams (ARCH-21). Each declaration is a subset of lib.dom, so core
// code also type-checks in the app project, which must not include this file
// because the two declarations would conflict.
//
// There are no static members: AbortSignal.timeout would bypass Clock.

/** Cancels the operations that were given its signal. */
interface AbortController {
  readonly signal: AbortSignal;
  abort(reason?: unknown): void;
}

declare const AbortController: {
  new (): AbortController;
};

/** Tells a cancellable operation that it was cancelled, and why. */
interface AbortSignal {
  readonly aborted: boolean;
  readonly reason: unknown;
  throwIfAborted(): void;
  addEventListener(
    type: "abort",
    listener: () => void,
    options?: { once?: boolean },
  ): void;
  removeEventListener(type: "abort", listener: () => void): void;
}
