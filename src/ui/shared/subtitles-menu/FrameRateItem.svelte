<!--
@component One side of the Frame rate correction of a loaded Subtitle track: a
button that tells the frame rate picked, and the list that it opens in the
Subtitles menu (PLAY-27, SUB-28).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import {
    FRAME_RATES,
    type FrameRate,
    type FrameRateSide,
  } from "../../../core/subtitles/frame-rate.ts";
  import type { SubtitleTrack } from "../../../core/subtitles/subtitle-track.ts";
  import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
  import { frameRateCommand } from "../control-commands.ts";
  import RadioItem from "../controls/RadioItem.svelte";
  import { t } from "../messages.ts";
  import MenuList from "./MenuList.svelte";
  import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";

  let {
    number,
    side,
    track,
    menu,
    commands,
  }: {
    number: TrackNumber;
    side: FrameRateSide;
    track: SubtitleTrack;
    menu: SubtitlesMenuState;
    commands: Commands;
  } = $props();

  const frameRates = $derived(track.frameRates);
  const picked = $derived($frameRates[side]);

  /** What a frame rate is called; null is "Not set". */
  const nameOf = (fps: FrameRate | null) => fps ?? t("subtitles.not-set");

  /** Picks the frame rate of an item and closes the list. */
  function choose(fps: FrameRate | null, close: () => void) {
    commands.run(frameRateCommand(number, side, fps));
    close();
  }
</script>

<MenuList
  {number}
  item={side}
  {menu}
  text={t(`subtitles.frame-rate.${side}`, { fps: nameOf(picked) })}
  label={t(`subtitles.frame-rate-list.${side}`)}
>
  {#snippet children(close)}
    {#each [null, ...FRAME_RATES] as fps (fps)}
      <RadioItem checked={fps === picked} onclick={() => choose(fps, close)}>
        {nameOf(fps)}
      </RadioItem>
    {/each}
  {/snippet}
</MenuList>
