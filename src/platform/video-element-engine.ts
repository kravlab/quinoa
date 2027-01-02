// The `<video>` engine of ARCH-9: plays what the browser itself can play.
import type { AudioTrack } from "../core/audio/audio-track.ts";
import type { PickedFile } from "../core/file-access.ts";
import { createValue, type Observable } from "../core/observable.ts";
import type {
  EmbeddedTextTrack,
  EngineContainer,
  Playback,
  PlayerEngine,
} from "../core/player-engine.ts";
import { untilAborted } from "../core/until-aborted.ts";
import { AudioTrackSwitch } from "./audio-track-switch.ts";
import { audioTracksOf, type AudioTracks } from "./audio-tracks-of.ts";
import { ElementPlayer } from "./element-player.ts";
import type { HeldPlayback } from "./held-playback.ts";
import { loadMetadata, unload } from "./load-metadata.ts";
import { playedFile } from "./played-file.ts";

/** Plays one file that a FileAccess of platform gave (ARCH-11). */
export class VideoElementEngine implements PlayerEngine {
  // During a switch the report stays what is held, also after an error: the switch
  // may still find a way back.
  readonly #player = new ElementPlayer(() => this.#held?.playback ?? null);
  #audioTracks: readonly AudioTrack[] = [];
  readonly #currentAudioTrack = createValue<number | null>(null);
  /** null until the video has opened. */
  #audioTrackSwitch: AudioTrackSwitch | null = null;

  /** What the element says about itself, as of the last report. */
  get playback(): Observable<Playback> {
    return this.#player.playback;
  }

  /** What stands for the element while it loads the video again; null otherwise. */
  get #held(): HeldPlayback | null {
    return this.#audioTrackSwitch?.held ?? null;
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
  async open(picked: PickedFile, signal: AbortSignal): Promise<void> {
    const file = playedFile(picked, signal);
    const { video, closing } = this.#player;
    // Closing the engine gives up as well: the element would never answer.
    const until = AbortSignal.any([signal, closing]);
    let audioTracks: AudioTracks;
    try {
      // Side by side: the header is read from the file, not from the element.
      [audioTracks] = await Promise.all([
        untilAborted(audioTracksOf(file, video), until),
        loadMetadata(video, file, file.file, until),
      ]);
    } catch (cause) {
      // The video may have loaded before the header was read.
      unload(video);
      throw cause;
    }
    this.#audioTracks = audioTracks.list;
    this.#currentAudioTrack.set(audioTracks.heardFirst);
    this.#audioTrackSwitch = new AudioTrackSwitch({
      video,
      file,
      tracks: audioTracks,
      current: this.#currentAudioTrack,
      ofElement: () => this.#player.ofElement(),
      changed: () => this.#player.followFrames(),
      closing,
    });
    this.#player.opened();
  }

  /** The surface is the `<video>` element itself. */
  showIn(container: EngineContainer): void {
    this.#player.showIn(container);
  }

  /** What is held plays once its switch is over. */
  async play(): Promise<void> {
    if (this.#player.closing.aborted) return;
    if (this.#held) return this.#held.play();
    // A switch that comes before the start has the video start at its end.
    return this.#player.play(() => this.#held?.untilStarted());
  }

  /** The element reports it when it has paused. */
  pause(): void {
    (this.#held ?? this.#player).pause();
  }

  /** What is held moves, or else the element. */
  seekTo(ms: number): void {
    (this.#held ?? this.#player).seekTo(ms);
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
    if (this.#player.closing.aborted) return;
    if (!this.#audioTrackSwitch) throw new Error("No video is open.");
    await this.#audioTrackSwitch.to(number);
  }

  /** Stops and leaves the container. */
  close(): void {
    if (this.#player.closing.aborted) return;
    // Also ends what waits for a switch to start the video.
    this.pause();
    this.#player.close();
    unload(this.#player.video);
  }
}
