// The second engine of ADR 0005: plays an old file by converting it meanwhile.
import { readAudioHeader } from "../core/audio/audio-header.ts";
import type { AudioTrack } from "../core/audio/audio-track.ts";
import type { PickedFile } from "../core/file-access.ts";
import { createValue, type Observable } from "../core/observable.ts";
import {
  VideoOpenError,
  type EmbeddedTextTrack,
  type EngineContainer,
  type Playback,
  type PlayerEngine,
} from "../core/player-engine.ts";
import { untilAborted } from "../core/until-aborted.ts";
import { ConvertedMedia } from "./converted-media.ts";
import { ElementPlayer } from "./element-player.ts";
import { unload, whyNotLoaded } from "./load-metadata.ts";
import type { LocalFile } from "./local-file.ts";
import { playedFile } from "./played-file.ts";

/** Plays one file that a FileAccess of platform gave (ARCH-11). */
export class ConvertingEngine implements PlayerEngine {
  readonly #player = new ElementPlayer();
  /** null until a file is being opened. */
  #media: ConvertedMedia | null = null;
  #audioTracks: readonly AudioTrack[] = [];
  readonly #currentAudioTrack = createValue<number | null>(null);
  #hasOpened = false;

  /** What the element says about itself, as of the last report. */
  get playback(): Observable<Playback> {
    return this.#player.playback;
  }

  /** True for every file: only reading it tells (D24). */
  canPlay(): boolean {
    return true;
  }

  /** Converts the beginning of the file until the element has its metadata. */
  async open(picked: PickedFile, signal: AbortSignal): Promise<void> {
    const file = playedFile(picked, signal);
    signal.throwIfAborted();
    const { video, closing } = this.#player;
    // Closing the engine gives up as well: the Worker would never answer.
    const until = AbortSignal.any([signal, closing]);
    const media = this.#makeMedia();
    try {
      await this.#load(media, file, until);
    } catch (cause) {
      media.close();
      unload(video);
      throw cause;
    }
    this.#media = media;
    this.#hasOpened = true;
    this.#player.on("seeking", () => media.moved());
    this.#player.on("timeupdate", () => media.wentOn());
    this.#player.opened();
  }

  /** Starts the Workers; rejects as `open` in a browser that lacks what it takes. */
  #makeMedia(): ConvertedMedia {
    if (!("MediaSource" in window)) throw new VideoOpenError("unsupported");
    return new ConvertedMedia(this.#player.video, (cause) =>
      this.#player.fail(cause),
    );
  }

  /** Opens `file` in `media`, and finds out about its Audio tracks. */
  async #load(
    media: ConvertedMedia,
    file: LocalFile,
    until: AbortSignal,
  ): Promise<void> {
    // It knows the default track, which the Worker cannot tell. A header that cannot
    // be read is left to the Worker.
    const header = await untilAborted(
      readAudioHeader(file).catch(() => null),
      until,
    );
    const told = header?.tracks ?? [];
    const defaults = told.filter(({ isDefault }) => isDefault);
    const opened = await untilAborted(
      media.read(
        file.file,
        defaults.map(({ number }) => number),
      ),
      until,
    );
    try {
      await media.load(opened, until);
    } catch (cause) {
      until.throwIfAborted();
      throw new VideoOpenError(await whyNotLoaded(file), { cause });
    }
    this.#audioTracks = opened.audioTracks.map((track, index) => {
      const { language, name, codec, channels, isDefault } =
        told[index] ?? track;
      const { number, playable } = track;
      return { number, language, name, codec, channels, isDefault, playable };
    });
    this.#currentAudioTrack.set(opened.heardAudio);
  }

  /** The surface is the `<video>` element itself. */
  showIn(container: EngineContainer): void {
    this.#player.showIn(container);
  }

  /** As the element does; it waits by itself for what is not converted yet. */
  play(): Promise<void> {
    return this.#player.play();
  }

  /** The element reports it when it has paused. */
  pause(): void {
    this.#player.pause();
  }

  /** The position is converted from, when it is not yet. */
  seekTo(ms: number): void {
    this.#player.seekTo(ms);
  }

  /** Changes how fast the video plays, also one that is opened later. */
  setSpeed(speed: number): void {
    this.#player.setSpeed(speed);
  }

  /** Changes how loud the video is, also while the sound is off. */
  setVolume(volume: number): void {
    this.#player.setVolume(volume);
  }

  /** Turns the sound off or on; the volume stays. */
  setMuted(muted: boolean): void {
    this.#player.setMuted(muted);
  }

  /** None: subtitles inside an old file are not read (ARCH-9). */
  embeddedTextTracks(): readonly EmbeddedTextTrack[] {
    return [];
  }

  /** All of the file; only the one that is heard can be played. */
  audioTracks(): readonly AudioTrack[] {
    return this.#audioTracks;
  }

  /** The one that the file opened with. */
  get currentAudioTrack(): Observable<number | null> {
    return this.#currentAudioTrack;
  }

  /** Takes only the one that is heard already. */
  async switchAudioTrack(number: number): Promise<void> {
    if (this.#player.closing.aborted) return;
    if (!this.#hasOpened) throw new Error("No video is open.");
    const { error } = this.#player;
    if (error) throw new Error("Playback has failed.", { cause: error.cause });
    if (number === this.#currentAudioTrack.get()) return;
    throw new RangeError(`The Audio track ${number} cannot be played.`);
  }

  /** Stops, ends the Workers and leaves the container. */
  close(): void {
    if (this.#player.closing.aborted) return;
    this.pause();
    this.#player.close();
    this.#media?.close();
    unload(this.#player.video);
  }
}
