<!--
@component The controls of the open video (PLAY-1, UI-9). Every one of them runs
a command by its id (UI-5).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";
  import TimeSlider from "./TimeSlider.svelte";

  let {
    playbackSession,
    commands,
  }: { playbackSession: PlaybackSession; commands: Commands } = $props();
  const playback = $derived(playbackSession.playback);
</script>

<div class="panel">
  <Button
    label={$playback.paused ? t("panel.play") : t("panel.pause")}
    onclick={() => commands.run(BUTTONS.playPause)}
  >
    <Icon name={$playback.paused ? "play" : "pause"} />
  </Button>
  <TimeSlider playback={$playback} {commands} />
  <Button onclick={() => commands.run(BUTTONS.openFile)}>
    {t("panel.open")}
  </Button>
</div>

<style>
  .panel {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    background: var(--panel);
  }
</style>
