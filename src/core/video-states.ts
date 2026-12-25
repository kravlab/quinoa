// Finding the Video state of a video that is being opened, and writing that of
// the open one (OPEN-9 to OPEN-12, STORE-12).
import type { Repositories } from "./app-storage.ts";
import type { Clock } from "./clock.ts";
import type { PickedFile } from "./file-access.ts";
import type { Hasher } from "./hasher.ts";
import type { IdGenerator } from "./id-generator.ts";
import { liveRecord } from "./live-record.ts";
import type { VideoState } from "./records.ts";
import type { Saving } from "./saving.ts";
import {
  createSessionSaver,
  NEVER_SAVES,
  type SessionToSave,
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
  createSaver(session: SessionToSave): SessionSaver;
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
interface RecordLocation {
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
  const write = (location: RecordLocation, content: VideoState) => {
    const { id, key, storedAt } = location;
    const record = liveRecord(clock, { id, key, content });
    return saving.write(async ({ videoStates }) => {
      if (storedAt === key) return videoStates.put(record);
      await videoStates.rekey(storedAt, record);
      location.storedAt = key;
    });
  };

  /** The open session, if it is saved, with the record it is saved in. */
  let openSession: {
    readonly location: RecordLocation;
    readonly state: SessionToSave["state"];
  } | null = null;

  /** A video with a record at `location`, whose session begins with `start`. */
  const found = (
    location: RecordLocation,
    start: FoundVideo["start"],
  ): FoundVideo => ({
    start,
    failure: null,
    createSaver(session) {
      const saver = createSessionSaver(session, {
        clock,
        write: (state) => write(location, state),
      });
      // Moved only now that the video has opened: a lookup that is given up must
      // write nothing. An open session of the same video sees to it itself.
      if (
        location.storedAt !== location.key &&
        openSession?.location !== location
      ) {
        void saver.save();
      }
      const opened = { location, state: session.state };
      openSession = opened;
      return {
        save: saver.save,
        close() {
          saver.close();
          // The session that takes its place is there already.
          if (openSession === opened) openSession = null;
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
        if (openSession?.location.key === key) {
          return found(openSession.location, openSession.state);
        }
        const storage = await saving.opened;
        const stored =
          storage && (await lookUp(video, key, storage.repositories));
        const location: RecordLocation = {
          id: stored?.record.id ?? idGenerator.newId(),
          key,
          storedAt: stored?.storedAt ?? key,
        };
        return found(location, () => stored && stored.record.content);
      } catch (cause) {
        // Waited for also after a file that cannot be read: the session starts
        // with the font sizes of the App settings. The failure is told even
        // when nothing is ever saved (OPEN-12, ERR-17).
        await saving.opened;
        const failure = { cause };
        return { start: () => null, failure, createSaver: () => NEVER_SAVES };
      }
    },
  };
}
