// What the tests about stored records share: videos whose Video fingerprints are
// known, their Video states, and reading the App settings.
import {
  APP_SETTINGS_KEY,
  type AppSettings,
  type LiveRecord,
  type VideoState,
} from "../records.ts";
import { AppHarness, settled } from "./app-harness.ts";
import type { FakeAppStorage } from "./fake-app-storage.ts";

/**
 * The Video fingerprints of the files that `namedFile` makes of these names,
 * computed with `sha256sum` over the names.
 */
const KEYS = {
  "Episode 1.mp4":
    "v1:13:bb8ba3675304af0089bff6787f3d885bdf1c3571372bda959326cf34266fb2ed",
  "Episode 2.mp4":
    "v1:13:4744cc731d9220dd71b1e7edc46d69105f467914aef0a0ad38550092248009d3",
} as const;

/** The name of a video whose key is known. */
type KnownVideo = keyof typeof KEYS;

/** The id of the records that `recordOf` makes. */
const STORED_ID = "11111111-1111-4111-8111-111111111111";

/** The record of `video` as an earlier visit left it, with `state` in it. */
export const recordOf = (
  video: KnownVideo,
  state: Partial<VideoState> = {},
): LiveRecord<VideoState> => ({
  id: STORED_ID,
  key: KEYS[video],
  schemaVersion: 1,
  modifiedAt: 1000,
  deleted: false,
  content: { speed: 1, positionMs: 0, tracks: { 1: null, 2: null }, ...state },
});

/** Puts a record into `storage` as an earlier visit would have. */
export async function storeVideo(
  storage: FakeAppStorage,
  record: LiveRecord<VideoState>,
): Promise<void> {
  const { videoStates, close } = await storage.open();
  await videoStates.put(record);
  close();
}

/** What is stored under a key; null when there is nothing. */
export async function storedUnder(
  { storage }: AppHarness,
  key: string,
): Promise<LiveRecord<VideoState> | null> {
  const { videoStates, close } = await storage.open();
  const record = await videoStates.find(key);
  close();
  return record;
}

/** What is stored of a video. */
export const storedOf = (harness: AppHarness, video: KnownVideo) =>
  storedUnder(harness, KEYS[video]);

/** The record of the App settings as it is stored; null when there is none. */
export async function storedSettings({
  storage,
}: AppHarness): Promise<LiveRecord<AppSettings> | null> {
  const { appSettings, close } = await storage.open();
  const record = await appSettings.find(APP_SETTINGS_KEY);
  close();
  return record;
}

/** One more visit of the same user: the app started anew on what is stored. */
export async function nextVisit({
  storage,
  clock,
  idGenerator,
}: AppHarness): Promise<AppHarness> {
  const harness = new AppHarness({ storage, clock, idGenerator });
  await settled();
  return harness;
}

/** The app whose storage holds this record and is open. */
export async function visitWith(
  record: LiveRecord<VideoState>,
  wiring?: ConstructorParameters<typeof AppHarness>[0],
): Promise<AppHarness> {
  const harness = new AppHarness(wiring);
  await storeVideo(harness.storage, record);
  await settled();
  return harness;
}
