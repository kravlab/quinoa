<!--
@component The Subtitle offset of a loaded Subtitle track in the Subtitles menu:
its value between the buttons that shift it by one step each (PLAY-13, SUB-31).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { SubtitleTrack } from "../../core/subtitles/subtitle-track.ts";
  import { OFFSET_STEP_MS } from "../../core/subtitles/timing.ts";
  import type { TrackNumber } from "../../core/subtitles/track-number.ts";
  import { t } from "../shared/messages.ts";
  import { formatOffset } from "../shared/time.ts";
  import { offsetStepCommand, trackCommand } from "./bindings.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let {
    number,
    track,
    commands,
  }: {
    number: TrackNumber;
    track: SubtitleTrack;
    commands: Commands;
  } = $props();
  const offsetMs = $derived(track.offsetMs);
</script>

<div class="offset">
  <Button
    label={t("subtitles.offset-earlier")}
    onclick={() => commands.run(offsetStepCommand(number, -OFFSET_STEP_MS))}
  >
    <Icon name="minus" />
  </Button>
  <span>{formatOffset($offsetMs)}</span>
  <Button
    label={t("subtitles.offset-later")}
    onclick={() => commands.run(offsetStepCommand(number, OFFSET_STEP_MS))}
  >
    <Icon name="plus" />
  </Button>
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
  }

  /* One width for the usual values, so the buttons around it do not move. */
  span {
    min-width: 4rem;
    text-align: center;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
