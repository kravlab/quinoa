// How the tests of the UI find the Audio menu and what is in it, and the Audio
// tracks they show.
import { page } from "vitest/browser";

import { audioTrack } from "../../../core/testing/audio-tracks.ts";

/** The button that opens the Audio menu. */
export const audioButton = page.getByRole("button", {
  name: "Audio",
  exact: true,
});

/** The open Audio menu. */
export const audioMenu = page.getByRole("menu", { name: "Audio", exact: true });

/** The rows of the open Audio menu, in their order. */
export const audioRows = audioMenu.getByRole("menuitemradio");

/** The places of the rows marked as the current Audio track, counted from 1. */
export const checkedAudioRows = () =>
  audioRows
    .elements()
    .flatMap((row, index) => (row.ariaChecked === "true" ? [index + 1] : []));

/** Four Audio tracks, of which the third cannot be played; the first is heard. */
export const FOUR_AUDIO_TRACKS = [
  audioTrack(1, { language: "en" }),
  audioTrack(2, { language: "en", name: "Commentary" }),
  audioTrack(3, {
    language: "ru",
    name: "Dub",
    codec: "AC-3",
    channels: 6,
    playable: false,
  }),
  audioTrack(4, { codec: "Opus" }),
];
