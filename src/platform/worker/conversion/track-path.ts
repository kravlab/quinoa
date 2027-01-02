// The way of one stream from the packets of the file to fragments. A stream that the
// browser can decode is only repackaged (D10): `RepackagedPicture` and `RepackagedSound`.
// Any other one is decoded and encoded again: `PicturePath` and `SoundPath`.
import type { FilterTeam } from "./filter-team.ts";
import type { OnFragment } from "./fragment-writer.ts";
import type { LibAv, Pointer } from "./libav.ts";

/** What a path is started with. */
export interface PathStart {
  readonly libav: LibAv;
  /** Serves the path of the picture until that is closed. */
  readonly team: FilterTeam;
  /** Seconds from which on the track is needed. */
  readonly from: number;
  readonly onFragment: OnFragment;
  /** An encoder has given something, which the next `convert` hands out. */
  readonly onEncoded: () => void;
}

/**
 * `onFragment` for the muxer of `track`, which first notes how far that reaches, so
 * that whoever gets the fragment finds `reached` up to date.
 */
export function noteReach(
  track: { reached: number },
  onFragment: OnFragment,
): OnFragment {
  return (bytes, to, ...rest) => {
    track.reached = to;
    onFragment(bytes, to, ...rest);
  };
}

/** One stream on its way, from one starting point on. */
export interface TrackPath {
  /** The index of the stream in the file. */
  readonly index: number;
  /**
   * Seconds at which what was taken in since the last `restart` starts to be shown;
   * null while that is not known. The file is sought further back when this is after
   * the position asked for.
   */
  readonly startsAt: number | null;
  /** Seconds up to which fragments were handed out. */
  readonly reached: number;
  /** Takes packets in, and frees them; `end` when none comes after them. */
  take(packets: readonly Pointer[], end: boolean): Promise<void>;
  /**
   * Forgets what was taken in, as the file is read from another place. `takesAny` has
   * pictures taken before the first keyframe as well, for a file that has none.
   */
  restart(takesAny: boolean): Promise<void>;
  /**
   * Hands out what can be made of what was taken in. `others` is how far the other
   * tracks have got, so that no track leaves playback waiting for one that has a hole.
   * What comes after `limit` may wait for a later call. Resolves with whether all is
   * handed out and nothing follows; then it is not called again.
   */
  convert(end: boolean, others: number, limit: number): Promise<boolean>;
  /** Frees everything, whatever is still under way. */
  close(): Promise<void>;
}
