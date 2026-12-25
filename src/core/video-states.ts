// Finding the Video state of a video that is being opened, and writing that of
// the open one (OPEN-9 to OPEN-12, STORE-12).
import type { Repositories } from "./app-storage.ts";
import type { Clock } from "./clock.ts";
import type { PickedFile } from "./file-access.ts";
import type { Hasher } from "./hasher.ts";
import type { IdGenerator } from "./id-generator.ts";
import type { LiveRecord, VideoState } from "./records.ts";
import type { Saving } from "./saving.ts";
import { SCHEMA_VERSION } from "./schema.ts";
import {
  createSessionSaver,
  NEVER_SAVES,
  type SavedSession,
  type SessionSaver,
} from "./session-saver.ts";
import type { FINGERPRINT_RULES } from "./video-fingerprint.ts";

/** What is known of a video once it has been looked up. */
export interface FoundVideo {
  /** What its Playback session starts with; null when nothing is remembered. */
  start(): VideoState | null;
  /**
   * Why it is not known what is remembered; null when it is. The session is then
   * never saved: a write would replace a state that only could not be read.
   */
  readonly failure: { readonly cause: unknown } | null;
  /** What saves its Playback session; called once, when the session is made. */
  createSaver(session: SavedSession): SessionSaver;
}

/** What Quinoa remembers of videos, as the player uses it. */
export interface VideoStates {
  /**
   * Looks `video` up by its Video fingerprint. It never rejects: a lookup that
   * fails gives a video of which nothing is known (OPEN-12).
   */
  find(video: PickedFile): Promise<FoundVideo>;
}

/** Which record a video has. */
interface RecordPlace {
  readonly id: string;
  /** Its Video fingerprint by the current rule. */
  readonly key: string;
  /** The key it is stored under: an older one until it has been moved. */
  storedAt: string;
}

/** The Video states that `saving` has stored. */
export function createVideoStates({
  saving,
  hasher,
  clock,
  idGenerator,
  fingerprintRules: [newest, ...older],
}: {
  saving: Saving;
  hasher: Hasher;
  clock: Clock;
  idGenerator: IdGenerator;
  /** The newest first. */
  fingerprintRules: typeof FINGERPRINT_RULES;
}): VideoStates {
  /**
   * The record of `video`, whose current key is `key`, and the key that it is
   * stored under; null when there is none under the key of any rule (OPEN-11).
   */
  const lookUp = async (
    video: PickedFile,
    key: string,
    { videoStates }: Repositories,
  ) => {
    const current = await videoStates.find(key);
    if (current) return { record: current, storedAt: key };
    for (const rule of older) {
      const storedAt = await rule.compute(video, hasher);
      const record = await videoStates.find(storedAt);
      if (record) return { record, storedAt };
    }
    return null;
  };

  /**
   * Writes the whole record of a video (STORE-12). As long as it stands under an
   * older key, that is a move, so that the next write is the retry of a move that
   * failed (STORE-15).
   */
  const write = (place: RecordPlace, content: VideoState) => {
    const { id, key, storedAt } = place;
    const record: LiveRecord<VideoState> = {
      id,
      key,
      schemaVersion: SCHEMA_VERSION,
      modifiedAt: clock.now(),
      deleted: false,
      content,
    };
    return saving.write(async ({ videoStates }) => {
      if (storedAt === key) return videoStates.put(record);
      await videoStates.rekey(storedAt, record);
      place.storedAt = key;
    });
  };

  /** The open session, if it is saved, with the record it is saved in. */
  let open: {
    readonly place: RecordPlace;
    readonly state: SavedSession["state"];
  } | null = null;

  /** A video with a record at `place`, whose session begins with `start`. */
  const found = (
    place: RecordPlace,
    start: FoundVideo["start"],
  ): FoundVideo => ({
    start,
    failure: null,
    createSaver(session) {
      const saver = createSessionSaver(session, {
        clock,
        write: (state) => write(place, state),
      });
      // Moved only now that the video has opened: a lookup that is given up must
      // write nothing. An open session of the same video sees to it itself.
      if (place.storedAt !== place.key && open?.place !== place) {
        void saver.save();
      }
      const opened = { place, state: session.state };
      open = opened;
      return {
        save: saver.save,
        close() {
          saver.close();
          // The session that takes its place is there already.
          if (open === opened) open = null;
        },
      };
    },
  });

  return {
    async find(video) {
      try {
        const key = await newest.compute(video, hasher);
        // Its record may be 5 s old. The open session stays the same until this
        // video takes its place or is given up.
        if (open?.place.key === key) return found(open.place, open.state);
        const storage = await saving.opened;
        const stored =
          storage && (await lookUp(video, key, storage.repositories));
        const place: RecordPlace = {
          id: stored?.record.id ?? idGenerator.newId(),
          key,
          storedAt: stored?.storedAt ?? key,
        };
        return found(place, () => stored && stored.record.content);
      } catch (cause) {
        // Waited for also after a file that cannot be read: the session starts
        // with the font sizes of the App settings. And a warning that nothing is
        // restored says nothing new when nothing is ever saved (STORE-16).
        const failure = (await saving.opened) && { cause };
        return { start: () => null, failure, createSaver: () => NEVER_SAVES };
      }
    },
  };
}
