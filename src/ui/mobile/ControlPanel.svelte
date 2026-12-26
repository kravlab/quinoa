<!--
@component The controls of the open video, for touch (PLAY-1, PLAY-9, UI-9). Every
one of them runs a command by its id (UI-5). There is no volume control: the
hardware keys of the device have the volume (PLAY-8).
-->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import type { Sound } from "../../core/sound.ts";
  import Button from "../shared/controls/Button.svelte";
  import FullscreenButton from "../shared/controls/FullscreenButton.svelte";
  import Icon from "../shared/controls/Icon.svelte";
  import MuteButton from "../shared/controls/MuteButton.svelte";
  import PlayPauseButton from "../shared/controls/PlayPauseButton.svelte";
  import SeekButtons from "../shared/controls/SeekButtons.svelte";
  import SpeedMenu from "../shared/controls/SpeedMenu.svelte";
  import TimeSlider from "../shared/controls/TimeSlider.svelte";
  import { t } from "../shared/messages.ts";
  import type { SubtitlesMenuState } from "../shared/subtitles-menu/subtitles-menu.svelte.ts";
  import SubtitlesMenu from "../shared/subtitles-menu/SubtitlesMenu.svelte";
  import { BUTTONS } from "./bindings.ts";
  import { closeOnSystemBack } from "./system-back.ts";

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
    /** The height of the stack of Notices, which the menus stay below. */
    coveredTop: number;
  } = $props();
  const playback = $derived(playbackSession.playback);
  const speed = $derived(playbackSession.speed);
  let speedMenuOpen = $state(false);

  // Back closes the open menu, and before it an open list (UI-12). The list is
  // watched after its menu, also when both open at once: the last one watched is
  // closed first.
  $effect(() => {
    if (speedMenuOpen) return closeOnSystemBack(() => (speedMenuOpen = false));
  });
  $effect(() => {
    if (subtitlesMenu.open) {
      return closeOnSystemBack(() => (subtitlesMenu.open = false));
    }
  });
  $effect(() => {
    if (subtitlesMenu.hasOpenList) {
      return closeOnSystemBack(() => subtitlesMenu.closeOpenList());
    }
  });
</script>

<div class="panel">
  <TimeSlider playback={$playback} {commands} />
  <div class="buttons">
    <PlayPauseButton playback={$playback} {commands} />
    <Button label={t("panel.stop")} onclick={() => commands.run(BUTTONS.stop)}>
      <Icon name="stop" />
    </Button>
    <SeekButtons {commands} />
    <MuteButton {sound} {commands} />
    <SpeedMenu
      speed={$speed}
      {commands}
      abovePanel
      {coveredTop}
      bind:open={speedMenuOpen}
    />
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
</div>

<style>
  /* The time slider has the first row for itself, as long as the screen, with
     the times at its end. */
  .panel {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 0.75rem;
    padding: 0 0.75rem 0.25rem;
    background: var(--panel);
    /* Small enough for all buttons to fit in two rows of a screen of 360 px, and
       in one of 740 px. */
    font-size: 0.875rem;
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
  }

  /* The buttons with a text, "Subtitles" and "Open": less room beside it, so
     that the two rows hold with a wide font of the system too. */
  .buttons > :global(button:not([aria-label])),
  .buttons :global([aria-haspopup="dialog"]) {
    padding-inline: 0.625rem;
  }
</style>
