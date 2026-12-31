// What the tests about the Audio tracks of a video share.
import type { AudioTrack } from "../audio/audio-track.ts";
import { onChange, read } from "../observable.ts";
import {
  APP_SETTINGS_KEY,
  type AppSettings,
  type VideoState,
} from "../records.ts";
import { AppHarness, settled } from "./app-harness.ts";
import { playbackSessionOf } from "./open-video.ts";
import { storedOf } from "./stored-video.ts";

/** An Audio track that can be played and has only its number, except `fields`. */
export const audioTrack = (
  number: number,
  fields: Partial<AudioTrack> = {},
): AudioTrack => ({
  number,
  language: null,
  name: null,
  codec: "AAC",
  channels: 2,
  isDefault: false,
  playable: true,
  ...fields,
});

/** Three that can be played and one that cannot; the first one is heard first. */
export const AUDIO_TRACKS: readonly AudioTrack[] = [
  audioTrack(1, { language: "en" }),
  audioTrack(2, { language: "ru", name: "Dub" }),
  audioTrack(3, { language: "ru", name: "Surround", playable: false }),
  audioTrack(4),
];

/** The code about a failed switch to the second of them. */
export const AUDIO_FAILED = {
  code: "play.audio-track-failed",
  params: { number: 2, language: "ru", name: "Dub" },
};

/** Opens `Episode 1.mp4` as a 10 s video with these Audio tracks. */
export async function openWithAudio(
  harness: AppHarness,
  audioTracks = AUDIO_TRACKS,
): Promise<void> {
  harness.nextOpen({ durationMs: 10_000, audioTracks });
  await harness.open("Episode 1.mp4");
}

/** The app with that video open. */
export async function withAudio(
  audioTracks = AUDIO_TRACKS,
): Promise<AppHarness> {
  const harness = new AppHarness();
  await openWithAudio(harness, audioTracks);
  return harness;
}

/** Chooses the Audio track of this number, as the list does, and waits as `open`. */
export async function chooseAudio(
  { app }: AppHarness,
  number: number,
): Promise<void> {
  app.commands.run({ id: "play.set-audio-track", args: { number } });
  await settled();
}

/** Goes to the next Audio track, as the key does, and waits as `open`. */
export async function nextAudio({ app }: AppHarness): Promise<void> {
  app.commands.run({ id: "play.next-audio-track" });
  await settled();
}

/** The number of the Audio track that the open Playback session shows as current. */
export const currentAudioOf = (harness: AppHarness): number | null =>
  read(playbackSessionOf(harness).currentAudioTrack);

/**
 * The numbers of the Audio tracks that the open Playback session names in its
 * feedback from now on, the oldest first.
 */
export function followAudioFeedback(harness: AppHarness): number[] {
  const told: number[] = [];
  onChange(playbackSessionOf(harness).feedback, (feedback) => {
    if (feedback?.code === "play.audio-track-changed") {
      told.push(feedback.params.number);
    }
  });
  return told;
}

/** What is stored of that video and of the App settings; undefined for no record. */
export async function storedAudio(harness: AppHarness): Promise<{
  readonly video: VideoState | undefined;
  readonly settings: AppSettings | undefined;
}> {
  const { appSettings, close } = await harness.storage.open();
  const settings = await appSettings.find(APP_SETTINGS_KEY);
  close();
  const video = await storedOf(harness, "Episode 1.mp4");
  return { video: video?.content, settings: settings?.content };
}
