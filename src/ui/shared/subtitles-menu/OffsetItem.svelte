<!--
@component The Subtitle offset of a loaded Subtitle track in the Subtitles menu:
its value between the buttons that shift it by one step each (PLAY-13, SUB-31).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import type { SubtitleTrack } from "../../../core/subtitles/subtitle-track.ts";
  import { OFFSET_STEP_MS } from "../../../core/subtitles/timing.ts";
  import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
  import {
    offsetStepCommand,
    setOffsetCommand,
    trackCommand,
  } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import { hasSignAndColon } from "../controls/sign-and-colon.ts";
  import Stepper from "../controls/Stepper.svelte";
  import { t } from "../messages.ts";
  import { formatOffset, formatOffsetSeconds } from "../time.ts";
  import { parseOffset } from "../typed-values.ts";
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
  const signAndColon = hasSignAndColon();
  const offsetMs = $derived(track.offsetMs);
  const value = $derived(formatOffset($offsetMs));
</script>

<div class="offset">
  <Stepper
    minus={{
      label: t("subtitles.offset-earlier"),
      onclick: () => commands.run(offsetStepCommand(number, "earlier")),
    }}
    {value}
    typed={{
      name: t("subtitles.offset-field"),
      label: t("subtitles.offset-value", { offset: value }),
      unit: t("subtitles.offset-unit"),
      now: $offsetMs,
      step: OFFSET_STEP_MS,
      write: formatOffsetSeconds,
      parse: parseOffset,
      set: (ms) => commands.run(setOffsetCommand(number, ms)),
      signAndColon,
    }}
    plus={{
      label: t("subtitles.offset-later"),
      onclick: () => commands.run(offsetStepCommand(number, "later")),
    }}
    onfieldchange={menu.setOpenField}
  />
  <!-- At zero it is only marked as unusable: a disabled one would drop the
       focus. The command then changes nothing. -->
  <Button
    aria-disabled={$offsetMs === 0}
    onclick={() => commands.run(trackCommand("sub.offset-reset", number))}
  >
    {t("subtitles.offset-reset")}
  </Button>
</div>

<style>
  .offset {
    display: flex;
    /* A narrow window gets the reset button on a row of its own. */
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    /* An open field shrinks before anything reaches beyond the menu. */
    min-width: 0;
  }
</style>
