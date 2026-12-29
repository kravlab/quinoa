import type { Report } from "../codes.ts";
import { createValue, type Observable } from "../observable.ts";
import type {
  Article,
  TranslationKind,
  TranslationRequest,
  TranslationResult,
  TranslationSource,
  TranslationSourceType,
} from "../translation/translation-source.ts";
import { hold } from "./fake-app-storage.ts";
import { unlessAborted } from "./unless-aborted.ts";

/** What a test may choose about the source. */
type Description = Partial<
  Pick<TranslationSource, "id" | "name" | "original" | "translates" | "shownIn">
>;

/** One call of `lookUp`, as the test sees it. */
export interface FakeLookup {
  readonly request: TranslationRequest;
  readonly signal: AbortSignal;
  /** Lets this lookup answer while the others stay held. */
  release(): void;
}

/** Stands in for a dictionary in unit tests: the test says what it knows. */
export class FakeTranslationSource implements TranslationSource {
  readonly id: string;
  readonly name: string;
  readonly original?: string;
  readonly translates: readonly TranslationKind[];
  readonly shownIn: TranslationSource["shownIn"];
  /** How a lookup of each text the test chose ends. */
  readonly #answers = new Map<string, () => TranslationResult>();
  readonly #lookups: FakeLookup[] = [];
  /** What a lookup waits for before it answers. */
  #gate: Promise<void> = Promise.resolve();

  /** Every lookup asked for so far, in order, cancelled ones included. */
  get lookups(): readonly FakeLookup[] {
    return this.#lookups;
  }

  /** A dictionary of Words, shown in its Tab, unless told otherwise. */
  constructor({
    id = "fake",
    name = "Fake dictionary",
    original,
    translates = ["word"],
    shownIn = "tab",
  }: Description = {}) {
    this.id = id;
    this.name = name;
    this.original = original;
    this.translates = translates;
    this.shownIn = shownIn;
  }

  /** Makes `text` be found with these articles; with none it is not found. */
  setArticles(text: string, articles: readonly Article[]): void {
    this.#answers.set(text, () =>
      articles.length ? { kind: "found", articles } : { kind: "not-found" },
    );
  }

  /**
   * Makes a lookup of `text` fail, as a source that cannot answer does; `cause` is
   * for the log.
   */
  fail(text: string, report: Report, cause?: unknown): void {
    this.#answers.set(text, () => ({ kind: "failed", report, cause }));
  }

  /** Makes a lookup of `text` reject with `cause`, which stands for a bug. */
  reject(text: string, cause: unknown): void {
    this.#answers.set(text, () => {
      throw cause;
    });
  }

  /**
   * Makes every later lookup wait, until the returned function lets them all go
   * and ends the holding.
   */
  holdLookups(): () => void {
    const { held, letGo } = hold();
    this.#gate = held;
    return () => {
      this.#gate = Promise.resolve();
      letGo();
    };
  }

  /**
   * Ends as the test chose for the text, "not-found" without a choice, unless
   * `signal` fires first.
   */
  async lookUp(
    request: TranslationRequest,
    signal: AbortSignal,
  ): Promise<TranslationResult> {
    const { held: released, letGo: release } = hold();
    this.#lookups.push({ request, signal, release });
    signal.throwIfAborted();
    await unlessAborted(Promise.race([this.#gate, released]), signal);
    return this.#answers.get(request.text)?.() ?? { kind: "not-found" };
  }
}

/** Stands in for a source type: the test says which sources are configured. */
export class FakeTranslationSourceType implements TranslationSourceType {
  readonly id = "fake";
  readonly #sources;
  #changedElsewhere = false;

  /** Starts with these sources configured, in the order of their Tabs. */
  constructor(sources: readonly TranslationSource[] = []) {
    this.#sources = createValue(sources);
  }

  /** The list the test set last. */
  get sources(): Observable<readonly TranslationSource[]> {
    return this.#sources;
  }

  /** Replaces the configured sources, as connecting a dictionary does. */
  setSources(sources: readonly TranslationSource[]): void {
    this.#changedElsewhere = false;
    this.#sources.set(sources);
  }

  /** Replaces them as another tab does. */
  setSourcesElsewhere(sources: readonly TranslationSource[]): void {
    this.#changedElsewhere = true;
    this.#sources.set(sources);
  }

  /** Whether the list was set as another tab does. */
  isChangedElsewhere(): boolean {
    return this.#changedElsewhere;
  }
}
