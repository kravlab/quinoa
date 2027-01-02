// What every engine that plays in a `<video>` element shares: reporting the element
// as a Playback, its commands and its surface, and what such an engine answers of
// itself (ARCH-9).
import type { AudioTrack } from "../core/audio/audio-track.ts";
import { createValue, type Observable } from "../core/observable.ts";
import {
  INITIAL_PLAYBACK,
  type EmbeddedTextTrack,
  type EngineContainer,
  type PictureSize,
  type Playback,
} from "../core/player-engine.ts";
import { unload } from "./load-metadata.ts";

/** One `<video>` element as an engine plays in it. What it loads is up to the engine. */
export class ElementPlayer {
  readonly video = document.createElement("video");
  readonly #playback = createValue<Playback>(INITIAL_PLAYBACK);
  readonly #standIn: () => Playback | null;
  #hasOpened = false;
  /** What the engine gave up for, as the element cannot know it; null for nothing. */
  #failure: Playback["error"] = null;
  /** The frame asked for last; asking stops while the video is paused. */
  #frame = 0;
  /** Fires when the engine is closed, which removes its listeners. */
  readonly #closing = new AbortController();

  /**
   * Nothing is loaded yet. `standIn` gives what is reported in the place of the
   * element while the element cannot speak for itself; null while it can.
   */
  constructor(standIn: () => Playback | null = () => null) {
    this.#standIn = standIn;
    // Set one by one, because the CSP of the app forbids a style attribute.
    this.video.style.display = "block";
    this.video.style.width = "100%";
    this.video.style.height = "100%";
    for (const type of ["seeked", "pause", "ratechange", "ended"]) {
      this.on(type, () => this.report());
    }
    this.on("play", () => this.followFrames());
  }

  /** Listens to an event of the element until the engine is closed. */
  on(type: string, listener: () => void): void {
    const { signal } = this.#closing;
    this.video.addEventListener(type, listener, { signal });
  }

  /** Fires when the engine is closed. */
  get closing(): AbortSignal {
    return this.#closing.signal;
  }

  /** What the element says about itself, as of the last report. */
  get playback(): Observable<Playback> {
    return this.#playback;
  }

  /** What playback has failed of; null while it has not. */
  get error(): Playback["error"] {
    const { error } = this.video;
    return this.#failure ?? (error && { cause: error });
  }

  /** Reports the video from now on; the engine calls it once it has opened. */
  opened(): void {
    this.#hasOpened = true;
    // Only from now on: an error before this rejects the opening instead.
    this.on("error", () => this.#stop());
    // Also from now on: nothing of the video is reported before it has opened.
    this.on("resize", () => this.report());
    // A hidden tab gets no animation frames, but still this event while its
    // sound goes on (PLAY-18).
    this.on("timeupdate", () => this.report());
    this.report();
  }

  /** Ends playback with an error that the element does not know of. */
  fail(cause: unknown): void {
    this.#failure ??= { cause };
    this.#stop();
  }

  /** Pauses after an error: the element itself keeps claiming to play (PLAY-19). */
  #stop(): void {
    this.video.pause();
    this.report();
  }

  /**
   * The size of the picture as the element shows it; null while it has none. The
   * object reported before, while the size is the same.
   */
  #pictureSize(): PictureSize | null {
    const { videoWidth: width, videoHeight: height } = this.video;
    if (width === 0 && height === 0) return null;
    const last = this.#playback.get().pictureSize;
    if (last?.width === width && last.height === height) return last;
    return { width, height };
  }

  /** Tells the subscribers the state of the video as it is now. */
  report(): void {
    // Nothing of a video that has not opened yet, although the element may have
    // loaded it while its header is still read.
    this.#playback.set(
      this.#hasOpened
        ? (this.#standIn() ?? this.ofElement())
        : { ...INITIAL_PLAYBACK },
    );
  }

  /** What the element says about itself. */
  ofElement(): Playback {
    const { currentTime, duration, paused, ended } = this.video;
    const timeMs = currentTime * 1000;
    // NaN without a file, Infinity when the file does not tell its duration.
    const durationMs = Number.isFinite(duration) ? duration * 1000 : null;
    // After a move to the end, the element says so only once it is there, too
    // late for a write at the seek (STORE-6). Chrome can even be later than
    // "seeked", with no event after it. In ms, as `seekTo` was told: a time
    // taken back to seconds can fall short of the duration.
    const isAtEnd = durationMs !== null && timeMs >= durationMs;
    return {
      timeMs,
      durationMs,
      paused,
      ended: ended || isAtEnd,
      error: this.error,
      pictureSize: this.#pictureSize(),
    };
  }

  /** Reports now and on every animation frame until the video pauses (PLAY-18). */
  followFrames(): void {
    // A pause and a play between two frames must not leave two loops running.
    cancelAnimationFrame(this.#frame);
    this.report();
    if (this.video.paused) return;
    this.#frame = requestAnimationFrame(() => this.followFrames());
  }

  /** The surface is the `<video>` element itself. */
  showIn(container: EngineContainer): void {
    if (!(container instanceof HTMLElement)) {
      throw new TypeError(
        "The <video> engine is shown only in an HTMLElement.",
      );
    }
    container.append(this.video);
  }

  /**
   * The element goes back to the start by itself after the end. After an error
   * nothing happens: the element would say that it plays, but never move. After
   * `close` neither: without a file its promise would never settle. What comes
   * before the start is no failure; then it resolves with what `interrupted` gives.
   */
  async play(interrupted?: () => Promise<void> | undefined): Promise<void> {
    if (this.closing.aborted || this.error) return;
    try {
      await this.video.play();
    } catch (cause) {
      // A pause or a close came first.
      if ((cause as DOMException).name === "AbortError") return interrupted?.();
      // It is no engine error: the next `play` may work.
      throw cause;
    }
  }

  /** The element reports it when it has paused. */
  pause(): void {
    this.video.pause();
  }

  /**
   * The element takes the new time at once but gets there later. It is reported
   * now, so that a next step counts from it; `seeked` reports it again (PLAY-18).
   */
  seekTo(ms: number): void {
    this.video.currentTime = ms / 1000;
    this.report();
  }

  /** Changes how fast the video plays, also one that is opened later. */
  setSpeed(speed: number): void {
    // The speed that loading a file sets the element back to.
    this.video.defaultPlaybackRate = speed;
    this.video.playbackRate = speed;
  }

  /** Changes how loud the video is, also while the sound is off. */
  setVolume(volume: number): void {
    this.video.volume = volume;
  }

  /** Turns the sound off or on; the volume stays. */
  setMuted(muted: boolean): void {
    this.video.muted = muted;
  }

  /**
   * Reports for the last time and leaves the container; the engine has paused and
   * then takes out what the element has loaded. Called once.
   */
  close(): void {
    // The last report: an element without a file is back at 0.
    this.report();
    this.#closing.abort();
    cancelAnimationFrame(this.#frame);
    this.video.remove();
  }
}

/**
 * What the engines that play in an `ElementPlayer` answer alike. How a video is
 * opened, played, paused, sought and switched is up to each.
 */
export abstract class ElementEngine {
  protected readonly player = new ElementPlayer(() => this.standIn());
  /** The Audio tracks of the video; empty until it has opened. */
  protected tracks: readonly AudioTrack[] = [];
  /** The number of the Audio track that is heard; null while that is not known. */
  protected readonly heard = createValue<number | null>(null);

  /** As the `standIn` of `ElementPlayer`. */
  protected standIn(): Playback | null {
    return null;
  }

  /** What the element says about itself, as of the last report. */
  get playback(): Observable<Playback> {
    return this.player.playback;
  }

  /** The surface is the `<video>` element itself. */
  showIn(container: EngineContainer): void {
    this.player.showIn(container);
  }

  /** Stops the video; how, the engine knows. */
  abstract pause(): void;

  /** Changes how fast the video plays, also one that is opened later. */
  setSpeed(speed: number): void {
    this.player.setSpeed(speed);
  }

  /** Changes how loud the video is, also while the sound is off. */
  setVolume(volume: number): void {
    this.player.setVolume(volume);
  }

  /** Turns the sound off or on; the volume stays. */
  setMuted(muted: boolean): void {
    this.player.setMuted(muted);
  }

  /** None: neither the element nor Quinoa reads subtitles inside a file (ARCH-9). */
  embeddedTextTracks(): readonly EmbeddedTextTrack[] {
    return [];
  }

  /** All that the file tells of, also those that cannot be played. */
  audioTracks(): readonly AudioTrack[] {
    return this.tracks;
  }

  /** Which one is heard, as far as it is known. */
  get currentAudioTrack(): Observable<number | null> {
    return this.heard;
  }

  /** Frees what the engine holds besides the element. */
  protected release(): void {}

  /** Stops, frees what is held and leaves the container. */
  close(): void {
    if (this.player.closing.aborted) return;
    // Also ends what waits for a switch to start the video.
    this.pause();
    this.player.close();
    this.release();
    unload(this.player.video);
  }
}
