// The requests for the Encoding item of a track, as the action "Change encoding"
// makes them (ERR-12).
import { read } from "../../../core/observable.ts";
import type { PlaybackSession } from "../../../core/player.ts";
import type { PanelTimer } from "../panel-timer.svelte.ts";
import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";

/**
 * Opens the Encoding item that core is asked for from now on: shows `panel`, and
 * in it `menu` with the list of the track. What is there already was asked for
 * before the UI began to follow the Playback session: it is old. The caller runs
 * what it gets back when it follows the Playback session no more.
 */
export function followEncodingRequests(
  { encodingRequest }: PlaybackSession,
  panel: Pick<PanelTimer, "show">,
  menu: SubtitlesMenuState,
): () => void {
  const old = read(encodingRequest);
  return encodingRequest.subscribe((request) => {
    if (!request || request === old) return;
    panel.show();
    menu.openList(request.track, "encoding");
  });
}
