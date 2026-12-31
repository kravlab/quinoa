<!--
@component The controls of the open video (PLAY-1, UI-9). Every one of them runs
a command by its id (UI-5).
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { App } from "../../core/app.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import type { Sound } from "../../core/sound.ts";
  import AudioMenu from "../shared/controls/AudioMenu.svelte";
  import FullscreenButton from "../shared/controls/FullscreenButton.svelte";
  import OpenButton from "../shared/controls/OpenButton.svelte";
  import PlayPauseButton from "../shared/controls/PlayPauseButton.svelte";
  import SeekButtons from "../shared/controls/SeekButtons.svelte";
  import SpeedMenu from "../shared/controls/SpeedMenu.svelte";
  import StopButton from "../shared/controls/StopButton.svelte";
  import TimeSlider from "../shared/controls/TimeSlider.svelte";
  import type { SubtitlesMenuState } from "../shared/subtitles-menu/subtitles-menu.svelte.ts";
  import SubtitlesMenu from "../shared/subtitles-menu/SubtitlesMenu.svelte";
  import Volume from "./Volume.svelte";

  let {
    playbackSession,
    sound,
    fullscreen,
    commands,
    subtitlesMenu,
    coveredTop,
    appMenu,
  }: {
    playbackSession: PlaybackSession;
    sound: Sound;
    fullscreen: App["fullscreen"];
    commands: Commands;
    subtitlesMenu: SubtitlesMenuState;
    /** The height of the stack of Notices; 0 without one. */
    coveredTop: number;
    /** The app menu with its button, the last one of the panel. */
    appMenu: Snippet;
  } = $props();
  const playback = $derived(playbackSession.playback);
  const speed = $derived(playbackSession.speed);
</script>

<div class="panel">
  <PlayPauseButton playback={$playback} {commands} />
  <StopButton {commands} />
  <SeekButtons {commands} />
  <TimeSlider playback={$playback} {commands} />
  <Volume {sound} {commands} />
  <SpeedMenu speed={$speed} {commands} />
  <AudioMenu {playbackSession} {commands} />
  <SubtitlesMenu
    menu={subtitlesMenu}
    {playbackSession}
    {commands}
    {coveredTop}
  />
  <FullscreenButton {fullscreen} {commands} />
  <OpenButton {commands} />
  <div class="end">{@render appMenu()}</div>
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
    /* "Audio", "Subtitles" and "Open": less room beside the text, so that a
       window of 320 px has the last two, fullscreen and the app menu in one row
       with a wide font of the system too. With "Audio" in that row the app menu
       takes another one. */
    --text-button-padding: 0.625rem;
  }

  /* At the right end of its row, under the menu it opens, also in a row that
     has room left. */
  .end {
    margin-left: auto;
  }
</style>
