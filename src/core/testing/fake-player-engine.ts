import type { AudioTrack } from "../audio/audio-track.ts";
import type { OpenFailureReason } from "../codes.ts";
import type { PickedFile } from "../file-access.ts";
import { createValue, type Observable } from "../observable.ts";
import {
  INITIAL_PLAYBACK,
  VideoOpenError,
  type EmbeddedTextTrack,
  type EngineContainer,
  type PictureSize,
  type Playback,
  type PlayerEngine,
} from "../player-engine.ts";
import { unlessAborted } from "./unless-aborted.ts";

/**
 * How opening ends: with a video, with a VideoOpenError for `reason`, or with
 * anything else, which stands for a bug.
 */
export type OpenEnd =
  | {
      readonly durationMs: number | null;
      /** null stands for a video whose picture has no known size. */
      readonly pictureSize?: PictureSize | null;
      /** None unless the test is about them. */
      readonly audioTracks?: readonly AudioTrack[];
      /** The number of the one heard first; that of the first playable one unless told. */
      readonly heardFirst?: number | null;
    }
  | { readonly reason: OpenFailureReason }
  | { readonly rejectsWith: unknown };

/** The size of the picture unless the test chooses another one. */
const FULL_HD: PictureSize = { width: 1920, height: 1080 };

/** A "pending" opening goes on until the test calls `settleOpen`. */
export type OpenOutcome = OpenEnd | "pending";

/** How a switch ends: with the Audio track in place, or with a rejection. */
export type SwitchEnd = "in place" | { readonly rejectsWith: unknown };

/** Stands in for the video in unit tests. Its time moves only in `advance`. */
export class FakePlayerEngine implements PlayerEngine {
  readonly #outcomeOf: (file: PickedFile) => OpenOutcome;
  #settle!: (end: OpenEnd) => void;
  readonly #settled = new Promise<OpenEnd>((resolve) => {
    this.#settle = resolve;
  });
  readonly #playback = createValue<Playback>(INITIAL_PLAYBACK);
  #audioTracks: readonly AudioTrack[] = [];
  readonly #currentAudioTrack = createValue<number | null>(null);
  readonly #switches: number[] = [];
  /** Tells the last switch how it ends; null while none is under way. */
  #endSwitch: ((end: SwitchEnd) => void) | null = null;
  /** How every switch ends by itself; null while the test ends them. */
  #switchEnd: SwitchEnd | null = "in place";
  #file: PickedFile | null = null;
  #container: EngineContainer | null = null;
  #speed = 1;
  #volume = 1;
  #muted = false;
  #closed = false;
  /** Why `play` is refused; null while it is not. */
  #refusal: { readonly cause: unknown } | null = null;
  /** How far `pause` lets a playing video go on. */
  #lateByMs = 0;

  /** Opens any file with `outcome`, or with what it gives for the file. */
  constructor(
    outcome: OpenOutcome | ((file: PickedFile) => OpenOutcome) = {
      durationMs: 10_000,
    },
  ) {
    this.#outcomeOf = typeof outcome === "function" ? outcome : () => outcome;
  }

  /** What the test has made of the video so far. */
  get playback(): Observable<Playback> {
    return this.#playback;
  }

  /** Changes what is reported. */
  #report(change: Partial<Playback>): void {
    this.#playback.set({ ...this.#playback.get(), ...change });
  }

  /** Ends with the chosen outcome, unless `signal` fires first. */
  async open(file: PickedFile, signal: AbortSignal): Promise<void> {
    this.#file = file;
    signal.throwIfAborted();
    const outcome = this.#outcomeOf(file);
    const end = await unlessAborted(
      outcome === "pending" ? this.#settled : Promise.resolve(outcome),
      signal,
    );
    if ("rejectsWith" in end) throw end.rejectsWith;
    if ("reason" in end) throw new VideoOpenError(end.reason);
    const { durationMs, pictureSize = FULL_HD, audioTracks = [] } = end;
    const playable = audioTracks.find((track) => track.playable);
    const { heardFirst = playable?.number ?? null } = end;
    this.#audioTracks = audioTracks;
    this.#currentAudioTrack.set(heardFirst);
    this.#report({ durationMs, pictureSize });
  }

  /** Ends a "pending" opening. */
  settleOpen(end: OpenEnd): void {
    this.#settle(end);
  }

  /** Makes every later `play` reject with `cause`, as a browser may refuse. */
  refusePlay(cause: unknown): void {
    this.#refusal = { cause };
  }

  /**
   * Stops with an error, as an engine does whose video breaks while open;
   * `paused: false` stands for one that still claims to play.
   */
  fail(cause: unknown, { paused = true } = {}): void {
    this.#report({ paused, error: { cause } });
  }

  /** Changes the size of the picture, as a video may during playback. */
  resizePicture(pictureSize: PictureSize): void {
    this.#report({ pictureSize });
  }

  /** Lets `advance` move the time, unless `play` is refused or after `close`. */
  play(): Promise<void> {
    if (this.#closed) return Promise.resolve();
    if (this.#refusal) return Promise.reject(this.#refusal.cause);
    const restart = this.#playback.get().ended ? { timeMs: 0 } : {};
    this.#report({ ...restart, paused: false, ended: false });
    return Promise.resolve();
  }

  /**
   * Makes every later `pause` stop a playing video `ms` further on, as a browser
   * may have gone on since its last report.
   */
  pauseLate(ms: number): void {
    this.#lateByMs = ms;
  }

  /** Makes `advance` do nothing. */
  pause(): void {
    const { timeMs, paused } = this.#playback.get();
    if (paused) return;
    this.#report({ timeMs: timeMs + this.#lateByMs, paused: true });
  }

  /** Moves at once, also while paused, and has ended when that is the end. */
  seekTo(ms: number): void {
    const { durationMs } = this.#playback.get();
    this.#report({
      timeMs: ms,
      ended: durationMs !== null && ms >= durationMs,
    });
  }

  /** Lets `ms` of the video go by, unless it is paused; it stops at the end. */
  advance(ms: number): void {
    const { timeMs, durationMs, paused } = this.#playback.get();
    // During a switch no other time is reported.
    if (paused || this.#endSwitch) return;
    if (durationMs !== null && timeMs + ms >= durationMs) {
      this.#report({ timeMs: durationMs, paused: true, ended: true });
    } else {
      this.#report({ timeMs: timeMs + ms });
    }
  }

  /** What the engine was told to open. */
  get file(): PickedFile | null {
    return this.#file;
  }

  /** Where the engine is shown, null while it is not. */
  get container(): EngineContainer | null {
    return this.#container;
  }

  /** Remembers the container. */
  showIn(container: EngineContainer): void {
    this.#container = container;
  }

  /** Expects to play anything: only `open` tells. */
  canPlay(): boolean {
    return true;
  }

  /** The last speed set. It does not change how far `advance` goes. */
  get speed(): number {
    return this.#speed;
  }

  /** Remembers the speed. */
  setSpeed(speed: number): void {
    this.#speed = speed;
  }

  /** The last volume set. */
  get volume(): number {
    return this.#volume;
  }

  /** Remembers the volume. */
  setVolume(volume: number): void {
    this.#volume = volume;
  }

  /** Whether the sound is off. */
  get muted(): boolean {
    return this.#muted;
  }

  /** Remembers whether the sound is off. */
  setMuted(muted: boolean): void {
    this.#muted = muted;
  }

  /** None, like the `<video>` engine (ARCH-9). */
  embeddedTextTracks(): readonly EmbeddedTextTrack[] {
    return [];
  }

  /** Those the opening ended with. */
  audioTracks(): readonly AudioTrack[] {
    return this.#audioTracks;
  }

  /** The one heard first until a switch has ended. */
  get currentAudioTrack(): Observable<number | null> {
    return this.#currentAudioTrack;
  }

  /** The numbers of the Audio tracks that were asked for, the last one last. */
  get switches(): readonly number[] {
    return this.#switches;
  }

  /** Ends at once, unless the test holds or refuses it. */
  async switchAudioTrack(number: number): Promise<void> {
    this.#switches.push(number);
    if (this.#closed) return;
    const { error } = this.#playback.get();
    if (error) throw new Error("Playback has failed.", { cause: error.cause });
    const track = this.#audioTracks.find((one) => one.number === number);
    if (!track?.playable) {
      throw new RangeError(`The Audio track ${number} cannot be played.`);
    }
    if (!this.#endSwitch && number === this.#currentAudioTrack.get()) return;
    // The older one resolves without its Audio track in place.
    this.#endSwitch?.("in place");
    let endThis!: (end: SwitchEnd) => void;
    const ending = new Promise<SwitchEnd>((resolve) => (endThis = resolve));
    this.#endSwitch = endThis;
    if (this.#switchEnd) endThis(this.#switchEnd);
    const end = await ending;
    // A newer switch or `close` may also have come after the end was told.
    if (this.#endSwitch !== endThis) return;
    this.#endSwitch = null;
    if (typeof end === "object") throw end.rejectsWith;
    this.#currentAudioTrack.set(number);
  }

  /** Keeps every later switch under way until the test calls `settleSwitch`. */
  holdSwitches(): void {
    this.#switchEnd = null;
  }

  /** Ends the switch under way: well, or with this cause. */
  settleSwitch(end: SwitchEnd = "in place"): void {
    this.#endSwitch?.(end);
  }

  /** Makes every later switch reject with `cause`. */
  refuseSwitch(cause: unknown): void {
    this.#switchEnd = { rejectsWith: cause };
  }

  /** Whether the engine was closed. */
  get closed(): boolean {
    return this.#closed;
  }

  /** Stops and leaves the container. */
  close(): void {
    this.pause();
    this.#endSwitch?.("in place");
    this.#endSwitch = null;
    this.#container = null;
    this.#closed = true;
  }
}
