<!--
@component The controls of the open video (PLAY-1, UI-9). Every one of them runs
a command by its id (UI-5).
-->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import type { Sound } from "../../core/sound.ts";
  import Button from "../shared/controls/Button.svelte";
  import FullscreenButton from "../shared/controls/FullscreenButton.svelte";
  import Icon from "../shared/controls/Icon.svelte";
  import PlayPauseButton from "../shared/controls/PlayPauseButton.svelte";
  import SeekButtons from "../shared/controls/SeekButtons.svelte";
  import SpeedMenu from "../shared/controls/SpeedMenu.svelte";
  import TimeSlider from "../shared/controls/TimeSlider.svelte";
  import { t } from "../shared/messages.ts";
  import type { SubtitlesMenuState } from "../shared/subtitles-menu/subtitles-menu.svelte.ts";
  import SubtitlesMenu from "../shared/subtitles-menu/SubtitlesMenu.svelte";
  import { BUTTONS } from "./bindings.ts";
  import Volume from "./Volume.svelte";

  let {
    playbackSession,
    sound,
    fullscreen,
    commands,
    subtitlesMenu,
    coveredTop,
  }: {
    playbackSession: PlaybackSession;
    sound: Sound;
    fullscreen: App["fullscreen"];
    commands: Commands;
    subtitlesMenu: SubtitlesMenuState;
    /** The height of the stack of Notices; 0 without one. */
    coveredTop: number;
  } = $props();
  const playback = $derived(playbackSession.playback);
  const speed = $derived(playbackSession.speed);
</script>

<div class="panel">
  <PlayPauseButton playback={$playback} {commands} />
  <Button label={t("panel.stop")} onclick={() => commands.run(BUTTONS.stop)}>
    <Icon name="stop" />
  </Button>
  <SeekButtons {commands} />
  <TimeSlider playback={$playback} {commands} />
  <Volume {sound} {commands} />
  <SpeedMenu speed={$speed} {commands} />
  <SubtitlesMenu
    menu={subtitlesMenu}
    {playbackSession}
    {commands}
    {coveredTop}
  />
  <FullscreenButton {fullscreen} {commands} />
  <Button onclick={() => commands.run(BUTTONS.openFile)}>
    {t("panel.open")}
  </Button>
</div>

<style>
  .panel {
    display: flex;
    /* A narrow window gets more rows, not controls beyond its edge. */
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    background: var(--panel);
  }
</style>
