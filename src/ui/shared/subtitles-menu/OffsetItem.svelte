<!--
@component The Subtitle offset of a loaded Subtitle track in the Subtitles menu:
its value between the buttons that shift it by one step each (PLAY-13, SUB-31).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import type { SubtitleTrack } from "../../../core/subtitles/subtitle-track.ts";
  import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
  import { offsetStepCommand, trackCommand } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import Stepper from "../controls/Stepper.svelte";
  import { t } from "../messages.ts";
  import { formatOffset } from "../time.ts";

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
  <Stepper
    minus={{
      label: t("subtitles.offset-earlier"),
      onclick: () => commands.run(offsetStepCommand(number, "earlier")),
    }}
    value={formatOffset($offsetMs)}
    plus={{
      label: t("subtitles.offset-later"),
      onclick: () => commands.run(offsetStepCommand(number, "later")),
    }}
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
  }
</style>
