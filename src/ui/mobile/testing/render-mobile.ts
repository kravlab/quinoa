// The states of the mobile UI that its tests start from.
import { statesOf } from "../../shared/testing/render-ui.ts";
import Mobile from "../Mobile.svelte";

export const {
  renderEmpty: renderMobile,
  renderPlayer,
  renderPlayerWithAudio,
  renderPlayerWithTracks,
  renderPlaying,
  renderWithNotices,
} = statesOf(Mobile);
