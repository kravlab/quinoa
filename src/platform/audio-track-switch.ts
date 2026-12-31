// Lets another Audio track of a file be heard in a `<video>` element, by loading a
// copy of the file with a changed header (ADR 0004).
import type { Value } from "../core/observable.ts";
import type { Playback } from "../core/player-engine.ts";
import type { AudioTracks } from "./audio-tracks-of.ts";
import { HeldPlayback } from "./held-playback.ts";
import { loadMetadata } from "./load-metadata.ts";
import type { LocalFile } from "./local-file.ts";

/** Switches between the Audio tracks of the file that `video` has loaded. */
export class AudioTrackSwitch {
  readonly #video: HTMLVideoElement;
  readonly #file: LocalFile;
  readonly #tracks: AudioTracks;
  readonly #current: Value<number | null>;
  readonly #ofElement: () => Playback;
  readonly #changed: () => void;
  readonly #closing: AbortSignal;
  /** What the element plays, or goes back to when a switch fails. */
  #heard: Blob;
  #held: HeldPlayback | null = null;
  /** Fires when a newer switch takes over. */
  #newest = new AbortController();

  /** Loads nothing yet: the file as it is lets `tracks.heardFirst` be heard. */
  constructor(parts: {
    video: HTMLVideoElement;
    file: LocalFile;
    tracks: AudioTracks;
    /** Set to the number of an Audio track as soon as it is in place. */
    current: Value<number | null>;
    /** What `video` says about itself. */
    ofElement: () => Playback;
    /** Called when there is something new to report. */
    changed: () => void;
    /** Fires when the engine is closed. */
    closing: AbortSignal;
  }) {
    this.#video = parts.video;
    this.#file = parts.file;
    this.#tracks = parts.tracks;
    this.#current = parts.current;
    this.#ofElement = parts.ofElement;
    this.#changed = parts.changed;
    this.#closing = parts.closing;
    this.#heard = parts.file.file;
  }

  /** What stands for the element while it loads; null while it speaks for itself. */
  get held(): HeldPlayback | null {
    return this.#held;
  }

  /** As `PlayerEngine.switchAudioTrack`. */
  async to(number: number): Promise<void> {
    const { error } = this.#held?.playback ?? this.#ofElement();
    if (error) throw new Error("Playback has failed.", { cause: error.cause });
    const track = this.#tracks.list.find((one) => one.number === number);
    if (!track?.playable) {
      throw new RangeError(`The Audio track ${number} cannot be played.`);
    }
    const isCurrent = number === this.#current.get();
    if (isCurrent && !this.#held) return;
    this.#newest.abort();
    this.#newest = new AbortController();
    const signal = AbortSignal.any([this.#newest.signal, this.#closing]);
    const held = this.#hold();
    // The way back is the very source that was heard, which is known to load.
    const source = isCurrent ? this.#heard : this.#tracks.copyFor(number);
    try {
      await this.#load(source, number, held, signal);
    } catch (cause) {
      if (signal.aborted) return;
      try {
        await this.#load(this.#heard, this.#current.get(), held, signal);
      } catch (failure) {
        if (!signal.aborted) held.fail(failure);
      }
      // A newer switch has taken over the way back as well.
      if (signal.aborted) return;
      throw cause;
    }
  }

  /** Holds the state of the element, or goes on holding that of the older switch. */
  #hold(): HeldPlayback {
    if (this.#held) return this.#held;
    const held = new HeldPlayback(
      this.#video,
      this.#ofElement(),
      this.#changed,
    );
    this.#held = held;
    // The last report may be older than the position held now.
    this.#changed();
    return held;
  }

  /**
   * Puts `source`, which lets the Audio track `number` be heard, into the element,
   * brings it to the state held, and then lets it speak for itself again.
   */
  async #load(
    source: Blob,
    number: number | null,
    held: HeldPlayback,
    signal: AbortSignal,
  ): Promise<void> {
    await loadMetadata(this.#video, this.#file, source, signal);
    await held.restore(signal);
    // Nothing may come between this look at the signal and the end of the switch.
    signal.throwIfAborted();
    this.#heard = source;
    this.#held = null;
    this.#current.set(number);
    this.#changed();
    held.release();
  }
}
