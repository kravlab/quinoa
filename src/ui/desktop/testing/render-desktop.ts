// The states of the desktop UI that its tests start from.
import { statesOf } from "../../shared/testing/render-ui.ts";
import Desktop from "../Desktop.svelte";

export const {
  renderEmpty: renderDesktop,
  renderPlayer,
  renderPlayerWithAudio,
  renderPlayerWithTracks,
  renderPlaying,
  renderWithNotices,
} = statesOf(Desktop);
