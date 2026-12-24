<!--
@component The controls of the open video (PLAY-1, UI-9). Every one of them runs
a command by its id (UI-5).
-->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import type { Sound } from "../../core/sound.ts";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";
  import SpeedMenu from "./SpeedMenu.svelte";
  import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";
  import SubtitlesMenu from "./SubtitlesMenu.svelte";
  import TimeSlider from "./TimeSlider.svelte";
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
  const active = $derived(fullscreen.active);
  const speed = $derived(playbackSession.speed);
</script>

<div class="panel">
  <Button
    label={$playback.paused ? t("panel.play") : t("panel.pause")}
    onclick={() => commands.run(BUTTONS.playPause)}
  >
    <Icon name={$playback.paused ? "play" : "pause"} />
  </Button>
  <Button label={t("panel.stop")} onclick={() => commands.run(BUTTONS.stop)}>
    <Icon name="stop" />
  </Button>
  <div class="moves">
    <Button
      label={t("panel.seek-back")}
      onclick={() => commands.run(BUTTONS.seekBack)}
    >
      <Icon name="back" />
    </Button>
    <Button
      label={t("panel.previous-cue")}
      onclick={() => commands.run(BUTTONS.previousCue)}
    >
      <Icon name="previous-cue" />
    </Button>
    <Button
      label={t("panel.cue-start")}
      onclick={() => commands.run(BUTTONS.cueStart)}
    >
      <Icon name="cue-start" />
    </Button>
    <Button
      label={t("panel.next-cue")}
      onclick={() => commands.run(BUTTONS.nextCue)}
    >
      <Icon name="next-cue" />
    </Button>
    <Button
      label={t("panel.seek-forward")}
      onclick={() => commands.run(BUTTONS.seekForward)}
    >
      <Icon name="forward" />
    </Button>
  </div>
  <TimeSlider playback={$playback} {commands} />
  <Volume {sound} {commands} />
  <SpeedMenu speed={$speed} {commands} />
  <SubtitlesMenu
    menu={subtitlesMenu}
    {playbackSession}
    {commands}
    {coveredTop}
  />
  {#if fullscreen.available}
    <Button
      label={$active
        ? t("panel.leave-fullscreen")
        : t("panel.enter-fullscreen")}
      onclick={() => commands.run(BUTTONS.fullscreen)}
    >
      <Icon name={$active ? "leave-fullscreen" : "fullscreen"} />
    </Button>
  {/if}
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

  /* One item of the panel, so that a narrow window does not part the buttons
     that move through the video. Without a gap they fit beside Play and Stop in
     a window of 320 px; the padding of each keeps the icons apart. */
  .moves {
    display: flex;
    flex: none;
  }
</style>
