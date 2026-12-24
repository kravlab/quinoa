<!--
@component What the Subtitles menu can do with a loaded Subtitle track, besides
picking another file (PLAY-13). Its items stand in the row of the track.
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import {
    FONT_SIZE_STEP_PERCENT,
    MAX_FONT_SIZE_PERCENT,
    MIN_FONT_SIZE_PERCENT,
  } from "../../core/subtitles/font-size.ts";
  import type { SubtitleTrack } from "../../core/subtitles/subtitle-track.ts";
  import type { TrackNumber } from "../../core/subtitles/track-number.ts";
  import { t } from "../shared/messages.ts";
  import { fontSizeCommand, trackCommand } from "./bindings.ts";
  import Button from "./Button.svelte";
  import EncodingItem from "./EncodingItem.svelte";
  import FrameRateItem from "./FrameRateItem.svelte";
  import Icon from "./Icon.svelte";
  import OffsetItem from "./OffsetItem.svelte";
  import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";

  let {
    number,
    track,
    menu,
    commands,
  }: {
    number: TrackNumber;
    track: SubtitleTrack;
    menu: SubtitlesMenuState;
    commands: Commands;
  } = $props();
  const visible = $derived(track.visible);
  const fontSize = $derived(track.fontSizePercent);

  /** Sets the font size `steps` steps larger, or smaller for a negative one. */
  function stepFontSize(steps: number) {
    const percent = $fontSize + steps * FONT_SIZE_STEP_PERCENT;
    commands.run(fontSizeCommand(number, percent));
  }
</script>

<!-- Pressed while the track is shown, so its name stays the same. -->
<Button
  aria-pressed={$visible}
  onclick={() => commands.run(trackCommand("sub.toggle-visible", number))}
>
  {t("subtitles.show")}
</Button>
<!-- At an end of the range a button is only marked as unusable: a disabled one
     would drop the focus. The command keeps the size within the range. -->
<div class="font-size">
  <Button
    label={t("subtitles.smaller")}
    aria-disabled={$fontSize <= MIN_FONT_SIZE_PERCENT}
    onclick={() => stepFontSize(-1)}
  >
    <Icon name="minus" />
  </Button>
  <span>
    {t("subtitles.font-size", { percent: $fontSize.toFixed(1) })}
  </span>
  <Button
    label={t("subtitles.larger")}
    aria-disabled={$fontSize >= MAX_FONT_SIZE_PERCENT}
    onclick={() => stepFontSize(1)}
  >
    <Icon name="plus" />
  </Button>
</div>
<Button onclick={() => commands.run(trackCommand("sub.unload", number))}>
  {t("command.sub.unload")}
</Button>
<FrameRateItem {number} side="source" {track} {menu} {commands} />
<FrameRateItem {number} side="target" {track} {menu} {commands} />
<OffsetItem {number} {track} {commands} />
<EncodingItem {number} {track} {menu} {commands} />

<style>
  .font-size {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  /* One width for every size, so the buttons around it do not move. */
  span {
    min-width: 4rem;
    text-align: center;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
