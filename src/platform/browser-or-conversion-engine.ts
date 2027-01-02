// The engine that the app creates for every file: the browser plays what it can, and
// Conversion the rest (ADR 0005, D10).
import type { AudioTrack } from "../core/audio/audio-track.ts";
import type {
  ConversionDecoder,
  DecoderState,
} from "../core/conversion-decoder.ts";
import { convertiblePictures } from "../core/convertible-picture.ts";
import type { PickedFile } from "../core/file-access.ts";
import {
  createValue,
  onChange,
  read,
  type Observable,
} from "../core/observable.ts";
import {
  INITIAL_PLAYBACK,
  VideoOpenError,
  type EmbeddedTextTrack,
  type EngineContainer,
  type Playback,
  type PlayerEngine,
} from "../core/player-engine.ts";
import { untilAborted } from "../core/until-aborted.ts";
import { ConvertingEngine } from "./converting-engine.ts";
import { VideoElementEngine } from "./video-element-engine.ts";

/** Whether `engine` has opened a file that has sound, but can play none of it. */
function isSilent(engine: PlayerEngine): boolean {
  const tracks = engine.audioTracks();
  return tracks.length > 0 && tracks.every(({ playable }) => !playable);
}

/** How the device stands with `decoder`, once it has been looked at. */
async function knownState(
  { state }: ConversionDecoder,
  signal: AbortSignal,
): Promise<DecoderState> {
  const now = read(state);
  if (now !== "checking") return now;
  let stop = () => {};
  const known = new Promise<DecoderState>((resolve) => {
    stop = onChange(state, resolve);
  });
  try {
    return await untilAborted(known, signal);
  } finally {
    stop();
  }
}

/**
 * Whether Conversion might show a picture of `file`: one that the decoder may show,
 * or one that this browser decodes, which Conversion only repackages (D10). A file
 * that is gone by now is unreadable.
 */
async function mayConvert(
  file: PickedFile,
  signal: AbortSignal,
): Promise<boolean> {
  try {
    const pictures = await untilAborted(convertiblePictures(file), signal);
    return pictures.some(
      (type) => type === null || MediaSource.isTypeSupported(type),
    );
  } catch (cause) {
    signal.throwIfAborted();
    throw new VideoOpenError("unreadable", { cause });
  }
}

/** An engine that has converted the beginning of `file`; it is closed when that fails. */
async function converted(
  file: PickedFile,
  signal: AbortSignal,
): Promise<PlayerEngine> {
  const engine = new ConvertingEngine();
  try {
    await engine.open(file, signal);
    return engine;
  } catch (cause) {
    engine.close();
    throw cause;
  }
}

/** Plays one file with the browser, or converts it when the browser cannot play it. */
export class BrowserOrConversionEngine implements PlayerEngine {
  readonly #decoder: ConversionDecoder;
  readonly #playback = createValue<Playback>(INITIAL_PLAYBACK);
  readonly #currentAudioTrack = createValue<number | null>(null);
  /** The one in use, which is that of the browser until Conversion takes over. */
  #engine: PlayerEngine = new VideoElementEngine();
  #hasOpened = false;
  /**
   * What was set before the video has opened, by what it is about: an engine that
   * takes over gets it as well.
   */
  readonly #settings = new Map<string, (engine: PlayerEngine) => void>();
  /** The position asked for before the video has opened; null for none. */
  #startMs: number | null = null;
  /** Fires when the engine is closed. */
  readonly #closing = new AbortController();

  /** `decoder` tells whether this device can convert; nothing here downloads it. */
  constructor(decoder: ConversionDecoder) {
    this.#decoder = decoder;
  }

  /** What the engine in use says, once the video has opened. */
  get playback(): Observable<Playback> {
    return this.#playback;
  }

  /** True for every file: only opening it tells (OPEN-5). */
  canPlay(): boolean {
    return true;
  }

  /** Opens the file with the browser, or else converts it. */
  async open(file: PickedFile, signal: AbortSignal): Promise<void> {
    // Closing the engine gives up as well.
    const until = AbortSignal.any([signal, this.#closing.signal]);
    const engine = await this.#choose(file, until);
    // It may have fired after the engine has opened but before this line.
    if (until.aborted) {
      engine.close();
      throw until.reason;
    }
    this.#use(engine);
  }

  /**
   * The engine that has opened `file`: that of the browser, unless Conversion shows a
   * picture or plays a sound that the browser cannot (D2).
   */
  async #choose(file: PickedFile, signal: AbortSignal): Promise<PlayerEngine> {
    const browser = this.#engine;
    try {
      await browser.open(file, signal);
    } catch (cause) {
      // The browser says the same of a file with a sound but no picture (OPEN-17).
      if (cause instanceof VideoOpenError && cause.reason === "unsupported") {
        return this.#convertRefused(file, cause, signal);
      }
      throw cause;
    }
    return isSilent(browser)
      ? this.#convertSilent(file, browser, signal)
      : browser;
  }

  /** As `#choose`, for a file of which the browser shows no picture. */
  async #convertRefused(
    file: PickedFile,
    refusal: VideoOpenError,
    signal: AbortSignal,
  ): Promise<PlayerEngine> {
    const state = await knownState(this.#decoder, signal);
    if (state === "unavailable") throw refusal;
    // A download would be in vain, and a cover is no video.
    if (!(await mayConvert(file, signal))) throw refusal;
    if (state !== "present") {
      throw new VideoOpenError("needs-decoder", { cause: refusal });
    }
    return converted(file, signal);
  }

  /**
   * As `#choose`, for a file that `browser` has opened but plays without its sound. It
   * goes on doing so when the sound cannot be had.
   */
  async #convertSilent(
    file: PickedFile,
    browser: PlayerEngine,
    signal: AbortSignal,
  ): Promise<PlayerEngine> {
    const state = await knownState(this.#decoder, signal);
    if (state !== "present") return browser;
    let engine: PlayerEngine;
    try {
      engine = await converted(file, signal);
    } catch {
      signal.throwIfAborted();
      return browser;
    }
    if (!isSilent(engine)) return engine;
    engine.close();
    return browser;
  }

  /** Lets `engine`, which has opened the video, play it from now on. */
  #use(engine: PlayerEngine): void {
    if (engine !== this.#engine) {
      for (const apply of this.#settings.values()) apply(engine);
      this.#engine.close();
      this.#engine = engine;
    }
    this.#settings.clear();
    this.#hasOpened = true;
    // Before anything is reported, so that nobody learns of another position.
    if (this.#startMs !== null) engine.seekTo(this.#startMs);
    // Never ended: what is subscribed to ends with this engine.
    engine.currentAudioTrack.subscribe((n) => this.#currentAudioTrack.set(n));
    engine.playback.subscribe((playback) => this.#playback.set(playback));
  }

  /** Has the engine in use, and one that takes over, do what is about `subject`. */
  #set(subject: string, apply: (engine: PlayerEngine) => void): void {
    apply(this.#engine);
    if (!this.#hasOpened) this.#settings.set(subject, apply);
  }

  /** The surface of an engine that takes over comes in the place of the other. */
  showIn(container: EngineContainer): void {
    this.#set("surface", (engine) => engine.showIn(container));
  }

  /** There is nothing to play before the video has opened. */
  async play(): Promise<void> {
    if (this.#hasOpened) await this.#engine.play();
  }

  /** As the engine in use does. */
  pause(): void {
    if (this.#hasOpened) this.#engine.pause();
  }

  /** Before the video has opened, this is where it will be then. */
  seekTo(ms: number): void {
    if (this.#hasOpened) this.#engine.seekTo(ms);
    else this.#startMs = ms;
  }

  /** Changes how fast the video plays, also one that is opened later. */
  setSpeed(speed: number): void {
    this.#set("speed", (engine) => engine.setSpeed(speed));
  }

  /** Changes how loud the video is, also while the sound is off. */
  setVolume(volume: number): void {
    this.#set("volume", (engine) => engine.setVolume(volume));
  }

  /** Turns the sound off or on; the volume stays. */
  setMuted(muted: boolean): void {
    this.#set("muted", (engine) => engine.setMuted(muted));
  }

  /** Those of the engine in use. */
  embeddedTextTracks(): readonly EmbeddedTextTrack[] {
    return this.#engine.embeddedTextTracks();
  }

  /** Those of the engine in use. */
  audioTracks(): readonly AudioTrack[] {
    return this.#hasOpened ? this.#engine.audioTracks() : [];
  }

  /** The one that the engine in use lets be heard. */
  get currentAudioTrack(): Observable<number | null> {
    return this.#currentAudioTrack;
  }

  /** As the engine in use does. */
  async switchAudioTrack(number: number): Promise<void> {
    if (this.#closing.signal.aborted) return;
    if (!this.#hasOpened) throw new Error("No video is open.");
    await this.#engine.switchAudioTrack(number);
  }

  /** Closes the engine in use, and ends an opening with what it has begun. */
  close(): void {
    this.#closing.abort();
    this.#engine.close();
  }
}
