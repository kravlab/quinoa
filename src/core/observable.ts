// The observable values core exposes through the Svelte store contract (ARCH-7).

/** A value the UI can follow, and read as a Svelte store, but not change. */
export interface Observable<T> {
  /** Returns the function that ends the subscription. */
  subscribe(run: (value: T) => void): () => void;
}

/** What `observable` holds now, for code that acts once instead of following it. */
export function read<T>(observable: Observable<T>): T {
  let current!: T;
  // subscribe calls back at once, as the store contract demands.
  observable.subscribe((value) => (current = value))();
  return current;
}

/**
 * Calls `run` for every change of `observable`, but not for the value it holds
 * now; returns the function that ends it. So `run` can end it by itself, which
 * a callback that `subscribe` makes before it returns cannot.
 */
export function onChange<T>(
  observable: Observable<T>,
  run: (value: T) => void,
): () => void {
  let subscribed = false;
  const unsubscribe = observable.subscribe((value) => {
    if (subscribed) run(value);
  });
  subscribed = true;
  return unsubscribe;
}

/** An observable value as its owner sees it. */
export interface Value<T> extends Observable<T> {
  /** The value held now, without subscribing. */
  get(): T;
  /**
   * Replaces the value and tells the subscribers before returning; a value that
   * is the same by `Object.is` tells nobody.
   */
  set(value: T): void;
}

/** A Value that starts as `initial`. */
export function createValue<T>(initial: T): Value<T> {
  let current = initial;
  // An object per subscription: one function may subscribe twice, and each
  // subscription ends on its own.
  const subscriptions = new Set<{ run: (value: T) => void }>();
  return {
    get: () => current,
    set(value) {
      if (Object.is(value, current)) return;
      current = value;
      // `current` and not `value`: a subscriber may call set again, and those
      // still to be notified must not receive the replaced value afterwards.
      for (const { run } of subscriptions) run(current);
    },
    subscribe(run) {
      const subscription = { run };
      subscriptions.add(subscription);
      run(current);
      return () => {
        subscriptions.delete(subscription);
      };
    },
  };
}
