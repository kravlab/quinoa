<!--
@component What the Subtitles menu can do with a loaded Subtitle track, besides
picking another file (PLAY-13). Its items stand in the row of the track.
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import {
    FONT_SIZE_STEP_PERCENT,
    MAX_FONT_SIZE_PERCENT,
    MIN_FONT_SIZE_PERCENT,
    toFontSize,
  } from "../../../core/subtitles/font-size.ts";
  import type { SubtitleTrack } from "../../../core/subtitles/subtitle-track.ts";
  import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
  import { fontSizeCommand, trackCommand } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import Stepper from "../controls/Stepper.svelte";
  import { t } from "../messages.ts";
  import { parsePercent } from "../typed-values.ts";
  import EncodingItem from "./EncodingItem.svelte";
  import FrameRateItem from "./FrameRateItem.svelte";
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
  /** A font size as it is shown and typed: with one decimal and no unit. */
  const writeFontSize = (percent: number) => percent.toFixed(1);
  /** The font size as it is shown. */
  const size = $derived(
    t("subtitles.font-size", {
      percent: writeFontSize($fontSize),
      unit: t("subtitles.font-size-unit"),
    }),
  );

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
<!-- A click on a button marked at an end of the range is safe: the command keeps
     the size within the range. -->
<Stepper
  minus={{
    label: t("subtitles.smaller"),
    unusable: $fontSize <= MIN_FONT_SIZE_PERCENT,
    onclick: () => stepFontSize(-1),
  }}
  value={size}
  typed={{
    name: t("subtitles.font-size-field"),
    label: t("subtitles.font-size-value", { size }),
    unit: t("subtitles.font-size-unit"),
    now: $fontSize,
    step: FONT_SIZE_STEP_PERCENT,
    write: writeFontSize,
    parse: parsePercent,
    nearest: toFontSize,
    set: (percent) => commands.run(fontSizeCommand(number, percent)),
  }}
  plus={{
    label: t("subtitles.larger"),
    unusable: $fontSize >= MAX_FONT_SIZE_PERCENT,
    onclick: () => stepFontSize(1),
  }}
  onfieldchange={menu.setOpenField}
/>
<Button onclick={() => commands.run(trackCommand("sub.unload", number))}>
  {t("command.sub.unload")}
</Button>
<FrameRateItem {number} side="source" {track} {menu} {commands} />
<FrameRateItem {number} side="target" {track} {menu} {commands} />
<OffsetItem {number} {track} {menu} {commands} />
<EncodingItem {number} {track} {menu} {commands} />
