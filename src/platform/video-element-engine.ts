// The `<video>` engine of ARCH-9: plays what the browser itself can play.
import type { AudioTrack } from "../core/audio/audio-track.ts";
import type { PickedFile } from "../core/file-access.ts";
import { createValue, type Observable } from "../core/observable.ts";
import {
  INITIAL_PLAYBACK,
  VideoOpenError,
  type EmbeddedTextTrack,
  type EngineContainer,
  type PictureSize,
  type Playback,
  type PlayerEngine,
} from "../core/player-engine.ts";
import { untilAborted } from "../core/until-aborted.ts";
import { AudioTrackSwitch } from "./audio-track-switch.ts";
import { audioTracksOf, type AudioTracks } from "./audio-tracks-of.ts";
import type { HeldPlayback } from "./held-playback.ts";
import { loadMetadata, unload } from "./load-metadata.ts";
import { LocalFile } from "./local-file.ts";
import { UnreadableFile } from "./unreadable-file.ts";

/** Plays one file that a FileAccess of platform gave (ARCH-11). */
export class VideoElementEngine implements PlayerEngine {
  readonly #video = document.createElement("video");
  readonly #playback = createValue<Playback>(INITIAL_PLAYBACK);
  #audioTracks: readonly AudioTrack[] = [];
  readonly #currentAudioTrack = createValue<number | null>(null);
  /** null until the video has opened. */
  #audioTrackSwitch: AudioTrackSwitch | null = null;
  /** The frame asked for last; asking stops while the video is paused. */
  #frame = 0;
  /** Fires when the engine is closed, which removes its listeners. */
  readonly #closing = new AbortController();

  /** Nothing is loaded before `open`. */
  constructor() {
    // Set one by one, because the CSP of the app forbids a style attribute.
    this.#video.style.display = "block";
    this.#video.style.width = "100%";
    this.#video.style.height = "100%";
    for (const type of ["seeked", "pause", "ratechange", "ended"]) {
      this.#on(type, () => this.#report());
    }
    this.#on("play", () => this.#followFrames());
  }

  /** Listens to an event of the element until the engine is closed. */
  #on(type: string, listener: () => void): void {
    const { signal } = this.#closing;
    this.#video.addEventListener(type, listener, { signal });
  }

  /** What the element says about itself, as of the last report. */
  get playback(): Observable<Playback> {
    return this.#playback;
  }

  /**
   * The size of the picture as the element shows it; null while it has none. The
   * object reported before, while the size is the same.
   */
  #pictureSize(): PictureSize | null {
    const { videoWidth: width, videoHeight: height } = this.#video;
    if (width === 0 && height === 0) return null;
    const last = this.#playback.get().pictureSize;
    if (last?.width === width && last.height === height) return last;
    return { width, height };
  }

  /** Tells the subscribers the state of the video as it is now. */
  #report(): void {
    this.#playback.set(this.#now());
  }

  /** What there is to report. */
  #now(): Playback {
    // Nothing of a video that has not opened yet, although the element may have
    // loaded it while its header is still read.
    if (!this.#audioTrackSwitch) return { ...INITIAL_PLAYBACK };
    return this.#held?.playback ?? this.#ofElement();
  }

  /** What stands for the element while it loads the video again; null otherwise. */
  get #held(): HeldPlayback | null {
    return this.#audioTrackSwitch?.held ?? null;
  }

  /** What the element says about itself. */
  #ofElement(): Playback {
    const { currentTime, duration, paused, ended, error } = this.#video;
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
      error: error && { cause: error },
      pictureSize: this.#pictureSize(),
    };
  }

  /** Reports now and on every animation frame until the video pauses (PLAY-18). */
  #followFrames(): void {
    // A pause and a play between two frames must not leave two loops running.
    cancelAnimationFrame(this.#frame);
    this.#report();
    if (this.#video.paused) return;
    this.#frame = requestAnimationFrame(() => this.#followFrames());
  }

  /**
   * True for every file. `canPlayType` cannot rule one out: its "" means "I do
   * not know this type" as well as "I cannot play it", and Chrome gives it for
   * a .mov that it plays. So its "", too, counts as a "maybe" (OPEN-5).
   */
  canPlay(): boolean {
    return true;
  }

  /** Loads the file until its metadata is there. */
  async open(file: PickedFile, signal: AbortSignal): Promise<void> {
    // There is no File the element could load.
    if (file instanceof UnreadableFile) {
      signal.throwIfAborted();
      throw new VideoOpenError("unreadable", { cause: file.cause });
    }
    // Only a mistake in wiring the app brings any other PickedFile here.
    if (!(file instanceof LocalFile)) {
      throw new TypeError("The <video> engine plays only a LocalFile.");
    }
    // Closing the engine gives up as well: the element would never answer.
    const until = AbortSignal.any([signal, this.#closing.signal]);
    let audioTracks: AudioTracks;
    try {
      // Side by side: the header is read from the file, not from the element.
      [audioTracks] = await Promise.all([
        untilAborted(audioTracksOf(file, this.#video), until),
        loadMetadata(this.#video, file, file.file, until),
      ]);
    } catch (cause) {
      // The video may have loaded before the header was read.
      unload(this.#video);
      throw cause;
    }
    this.#audioTracks = audioTracks.list;
    this.#currentAudioTrack.set(audioTracks.heardFirst);
    this.#audioTrackSwitch = new AudioTrackSwitch({
      video: this.#video,
      file,
      tracks: audioTracks,
      current: this.#currentAudioTrack,
      ofElement: () => this.#ofElement(),
      changed: () => this.#followFrames(),
      closing: this.#closing.signal,
    });
    // Only from now on: an error before this rejects the opening instead.
    this.#on("error", () => {
      // The element itself keeps claiming to play (PLAY-19). During a switch the
      // report stays what is held: the switch may still find a way back.
      this.#video.pause();
      this.#report();
    });
    // Also from now on: nothing of the video is reported before it has opened.
    this.#on("resize", () => this.#report());
    // A hidden tab gets no animation frames, but still this event while its
    // sound goes on (PLAY-18).
    this.#on("timeupdate", () => this.#report());
    this.#report();
  }

  /** The surface is the `<video>` element itself. */
  showIn(container: EngineContainer): void {
    if (!(container instanceof HTMLElement)) {
      throw new TypeError(
        "The <video> engine is shown only in an HTMLElement.",
      );
    }
    container.append(this.#video);
  }

  /**
   * The element goes back to the start by itself after the end. After an error
   * nothing happens: the element would say that it plays, but never move. After
   * `close` neither: without a file its promise would never settle.
   */
  play(): Promise<void> {
    if (this.#closing.signal.aborted) return Promise.resolve();
    if (this.#held) return this.#held.play();
    if (this.#video.error) return Promise.resolve();
    return this.#video.play().catch((cause: DOMException) => {
      // A pause or a close came first, which is no failure, or a switch, which has
      // the video start at its end.
      if (cause.name === "AbortError") return this.#held?.untilStarted();
      // It is no engine error: the next `play` may work.
      throw cause;
    });
  }

  /** The element reports it when it has paused. */
  pause(): void {
    if (this.#held) this.#held.pause();
    else this.#video.pause();
  }

  /**
   * The element takes the new time at once but gets there later. It is reported
   * now, so that a next step counts from it; `seeked` reports it again (PLAY-18).
   */
  seekTo(ms: number): void {
    if (this.#held) return this.#held.seekTo(ms);
    this.#video.currentTime = ms / 1000;
    this.#report();
  }

  /** Changes how fast the video plays, also one that is opened later. */
  setSpeed(speed: number): void {
    // The speed that loading a file sets the element back to.
    this.#video.defaultPlaybackRate = speed;
    this.#video.playbackRate = speed;
  }

  /** Changes how loud the video is, also while the sound is off. */
  setVolume(volume: number): void {
    this.#video.volume = volume;
  }

  /** Turns the sound off or on; the volume stays. */
  setMuted(muted: boolean): void {
    this.#video.muted = muted;
  }

  /** None: the element does not tell what is in the file (ARCH-9). */
  embeddedTextTracks(): readonly EmbeddedTextTrack[] {
    return [];
  }

  /** Those the header of the file tells of; none when Quinoa cannot read it. */
  audioTracks(): readonly AudioTrack[] {
    return this.#audioTracks;
  }

  /** Which one is heard, as far as the header of the file tells. */
  get currentAudioTrack(): Observable<number | null> {
    return this.#currentAudioTrack;
  }

  /** Loads the file again with a header that makes the browser play this one. */
  async switchAudioTrack(number: number): Promise<void> {
    if (this.#closing.signal.aborted) return;
    if (!this.#audioTrackSwitch) throw new Error("No video is open.");
    await this.#audioTrackSwitch.to(number);
  }

  /** Stops and leaves the container. */
  close(): void {
    if (this.#closing.signal.aborted) return;
    // Also ends what waits for a switch to start the video.
    this.pause();
    // The last report: an element without a file is back at 0.
    this.#report();
    this.#closing.abort();
    cancelAnimationFrame(this.#frame);
    this.#video.remove();
    unload(this.#video);
  }
}
