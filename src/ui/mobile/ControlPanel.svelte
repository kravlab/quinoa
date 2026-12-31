<!--
@component The controls of the open video, for touch (PLAY-1, PLAY-9, UI-9). Every
one of them runs a command by its id (UI-5). There is no volume control: the
hardware keys of the device have the volume (PLAY-8).
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { App } from "../../core/app.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import type { Sound } from "../../core/sound.ts";
  import AudioMenu from "../shared/controls/AudioMenu.svelte";
  import FullscreenButton from "../shared/controls/FullscreenButton.svelte";
  import MuteButton from "../shared/controls/MuteButton.svelte";
  import OpenButton from "../shared/controls/OpenButton.svelte";
  import PlayPauseButton from "../shared/controls/PlayPauseButton.svelte";
  import SeekButtons from "../shared/controls/SeekButtons.svelte";
  import SpeedMenu from "../shared/controls/SpeedMenu.svelte";
  import StopButton from "../shared/controls/StopButton.svelte";
  import TimeSlider from "../shared/controls/TimeSlider.svelte";
  import type { SubtitlesMenuState } from "../shared/subtitles-menu/subtitles-menu.svelte.ts";
  import SubtitlesMenu from "../shared/subtitles-menu/SubtitlesMenu.svelte";
  import type { closeOnSystemBack } from "./system-back.ts";

  let {
    playbackSession,
    sound,
    fullscreen,
    commands,
    subtitlesMenu,
    coveredTop,
    closeOnBack,
    appMenu,
  }: {
    playbackSession: PlaybackSession;
    sound: Sound;
    fullscreen: App["fullscreen"];
    commands: Commands;
    subtitlesMenu: SubtitlesMenuState;
    /** The height of the stack of Notices, which the menus stay below. */
    coveredTop: number;
    /** Watches for the Back that closes what is open, which counts as input. */
    closeOnBack: typeof closeOnSystemBack;
    /** The app menu with its button, in the row of the time slider. */
    appMenu: Snippet;
  } = $props();
  const playback = $derived(playbackSession.playback);
  const speed = $derived(playbackSession.speed);
  let speedMenuOpen = $state(false);
  let audioMenuOpen = $state(false);

  /**
   * Lets the system Back close something for as long as it is open. `isOpen` is
   * read in the effect, which thereby follows what it reads.
   */
  function closeByBackWhileOpen(isOpen: () => boolean, close: () => void) {
    $effect(() => {
      if (isOpen()) return closeOnBack(close);
    });
  }

  // Back closes the open menu, and before it an open list (UI-12). The list is
  // watched after its menu, also when both open at once: the last one watched is
  // closed first.
  closeByBackWhileOpen(
    () => speedMenuOpen,
    () => (speedMenuOpen = false),
  );
  closeByBackWhileOpen(
    () => audioMenuOpen,
    () => (audioMenuOpen = false),
  );
  closeByBackWhileOpen(
    () => subtitlesMenu.open,
    () => (subtitlesMenu.open = false),
  );
  closeByBackWhileOpen(
    () => subtitlesMenu.hasOpenList,
    () => subtitlesMenu.closeOpenList(),
  );
</script>

<div class="panel">
  <TimeSlider playback={$playback} {commands} />
  <div class="end">{@render appMenu()}</div>
  <div class="buttons">
    <PlayPauseButton playback={$playback} {commands} />
    <StopButton {commands} />
    <SeekButtons {commands} />
    <MuteButton {sound} {commands} />
    <SpeedMenu
      speed={$speed}
      {commands}
      abovePanel
      {coveredTop}
      bind:open={speedMenuOpen}
    />
    <AudioMenu
      {playbackSession}
      {commands}
      abovePanel
      {coveredTop}
      bind:open={audioMenuOpen}
    />
    <SubtitlesMenu
      menu={subtitlesMenu}
      {playbackSession}
      {commands}
      {coveredTop}
    />
    <FullscreenButton {fullscreen} {commands} />
    <OpenButton {commands} />
  </div>
</div>

<style>
  /* The time slider has the first row, with the times and the app menu button at
     its end. */
  .panel {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    column-gap: 0.75rem;
    padding: 0 0.75rem 0.25rem;
    background: var(--panel);
    /* Small enough for all buttons to fit in two rows of a screen of 360 px, and
       in one of 740 px; with the Audio button they may take one row more. */
    font-size: 0.875rem;
  }

  /* Nearer to the times and to the edge than the gap and the padding: the button
     has room of its own around its icon, and the slider needs the length. */
  .end {
    margin-inline: -0.5rem;
  }

  /* A narrow screen gets more rows, not controls beyond its edge. */
  .buttons {
    display: flex;
    flex-wrap: wrap;
    grid-column: 1 / -1;
    justify-content: center;
    gap: 0.25rem;
    /* Nearer to the edges than the slider: the buttons have a padding. */
    margin-inline: -0.5rem;
    /* The buttons with a text, "Audio", "Subtitles" and "Open": less room beside
       it, so that the two rows hold with a wide font of the system too. */
    --text-button-padding: 0.625rem;
  }
</style>
