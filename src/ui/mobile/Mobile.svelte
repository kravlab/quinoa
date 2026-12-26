<!-- @component The mobile UI, for touch (UI-1). -->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import EmptyArea from "../shared/EmptyArea.svelte";
  import FeedbackMessage from "../shared/FeedbackMessage.svelte";
  import { PANEL_COLOUR } from "../shared/panel-colour.ts";
  import Picture from "../shared/Picture.svelte";
  import PlaybackFailure from "../shared/reports/PlaybackFailure.svelte";
  import SubtitleLayer from "../shared/SubtitleLayer.svelte";
  import { followEncodingRequests } from "../shared/subtitles-menu/encoding-requests.ts";
  import { SubtitlesMenuState } from "../shared/subtitles-menu/subtitles-menu.svelte.ts";
  import "../shared/theme.css";
  import { BUTTONS } from "./bindings.ts";
  import ControlPanel from "./ControlPanel.svelte";
  import DictionarySettings from "./DictionarySettings.svelte";
  import Notice from "./Notice.svelte";
  import { PanelVisibility } from "./panel-visibility.ts";
  import "./touch.css";
  import TranslationSheet from "./TranslationSheet.svelte";

  let { app }: { app: App } = $props();
  const playbackSession = $derived(app.player.playbackSession);
  const openFailure = $derived(app.player.openFailure);
  const sound = $derived(app.player.sound);
  const notices = $derived(app.notices.visible);

  const playback = $derived($playbackSession?.playback);
  const playing = $derived($playback?.paused === false);
  const popUp = $derived($playbackSession?.popUp);
  const openPanel = $derived(app.openPanel);
  const settingsOpen = $derived($openPanel === "dictionaries");

  const panel = new PanelVisibility();
  const subtitlesMenu = new SubtitlesMenuState();
  /** The size of what holds the panel, whose height follows the screen's width. */
  let panelSize = $state.raw<ResizeObserverSize[]>();
  /** The size of the Translation pop-up, whose height follows what it shows. */
  let sheetSize = $state.raw<ResizeObserverSize[]>();
  // The subtitles stay above the panel while it is shown (PLAY-11), and above the
  // Translation pop-up, which lies over it, where that is higher (POP-25).
  const coveredBottom = $derived(
    Math.max(
      panel.shown ? (panelSize?.[0]?.blockSize ?? 0) : 0,
      $popUp ? (sheetSize?.[0]?.blockSize ?? 0) : 0,
    ),
  );
  /** The size of the stack of Notices, which has its padding also when empty. */
  let noticesSize = $state.raw<ResizeObserverSize[]>();
  // Track 2 stays below the stack while a Notice is shown (ERR-8). The inline
  // playback failure is no Notice.
  const coveredTop = $derived(
    $notices.length > 0 ? (noticesSize?.[0]?.blockSize ?? 0) : 0,
  );
  // A video that is paused, ended or failed keeps its panel, and so does an open
  // Translation pop-up, also until the browser reports its pause (PLAY-10).
  const mayHide = $derived(playing && !$popUp);
  $effect(() => {
    if (mayHide) return panel.whilePlaying();
  });
  /** Brings the control panel in sight: the settings would hide it. */
  function showPanel() {
    app.commands.run(BUTTONS.closePanel);
    panel.show();
  }

  // Opens the Encoding item that core is asked for, which a Notice over the
  // settings can do too (ERR-12).
  $effect(() => {
    if (!$playbackSession) return;
    return followEncodingRequests(
      $playbackSession,
      { show: showPanel },
      subtitlesMenu,
    );
  });
</script>

<svelte:window
  ontouchstartcapture={panel.ontouchstart}
  onpointerdowncapture={panel.onpointerdown}
/>

<main data-ui="mobile" style:--panel={PANEL_COLOUR}>
  <!-- `inert` here and on the panel: the dictionary settings hide the player, which
       goes on behind them (UI-9). -->
  <div class="video-area" data-testid="video-area" inert={settingsOpen}>
    {#if $playbackSession}
      <!-- Takes a tap on the video, which only shows the panel (PLAY-28). The
           Words lie in the subtitle layer, which lets a tap beside them through. -->
      <div role="presentation" onclick={() => panel.show()}>
        <Picture playbackSession={$playbackSession} />
      </div>
      <SubtitleLayer
        playbackSession={$playbackSession}
        commands={app.commands}
        {coveredBottom}
        {coveredTop}
      />
      <FeedbackMessage playbackSession={$playbackSession} />
    {:else}
      <EmptyArea failure={$openFailure} commands={app.commands} />
    {/if}
  </div>
  <!-- What the app has to say, after the picture to lie over it, and above the
       panel and the Translation pop-up, which never cover it. -->
  <div
    class={["messages", { "over-settings": settingsOpen }]}
    style:--covered-bottom="{coveredBottom}px"
  >
    <!-- The list is a new one each time, so the key keeps every Notice and its
         timer. -->
    <div class="notices" bind:borderBoxSize={noticesSize}>
      {#each $notices as notice (notice.id)}
        <Notice
          {notice}
          commands={app.commands}
          onclose={() => app.notices.close(notice.id)}
        />
      {/each}
    </div>
    <!-- Part of the player and no Notice, so the settings hide it too. -->
    {#if $playbackSession && !settingsOpen}
      <PlaybackFailure
        playbackSession={$playbackSession}
        commands={app.commands}
      />
    {/if}
  </div>
  {#if $playbackSession && panel.shown}
    <div class="controls" inert={settingsOpen} bind:borderBoxSize={panelSize}>
      <ControlPanel
        playbackSession={$playbackSession}
        sound={$sound}
        fullscreen={app.fullscreen}
        commands={app.commands}
        {subtitlesMenu}
        {coveredTop}
      />
    </div>
  {/if}
  {#if $popUp}
    <TranslationSheet
      popUp={$popUp}
      dictionaries={app.dictionaries}
      commands={app.commands}
      bind:size={sheetSize}
    />
  {/if}
  {#if settingsOpen}
    <DictionarySettings
      dictionaries={app.dictionaries}
      commands={app.commands}
      {coveredTop}
    />
  {/if}
</main>

<style>
  main {
    /* What a finger can hit: the least size of every control (UI-11). */
    --control-size: 48px;
    /* What a high stack of Notices leaves to the dictionary settings: their title
       with Back, and one more control. */
    --least-settings: 9rem;

    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    height: 100dvh;
  }

  /* The whole screen, under the panel too: it lies over the video (PLAY-10), so
     the picture does not move when the panel goes. */
  .video-area {
    position: relative;
    grid-area: 1 / 1 / -1 / -1;
    min-width: 0;
  }

  /* Positioned as well, or the video area would be painted over it. */
  .controls {
    position: relative;
    grid-area: 2 / 1;
  }

  /* The first row, which ends where the panel begins. A screen too low for all
     of it scrolls. */
  .messages {
    position: relative;
    grid-area: 1 / 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    /* Lower than the row while the Translation pop-up is higher than the panel. */
    max-height: calc(100dvh - var(--covered-bottom));
    /* Not sideways, where a Notice follows the finger that swipes it. */
    overflow: hidden auto;
    /* Only the messages themselves take the touches from the picture. */
    pointer-events: none;
  }

  /* Over the dictionary settings, which cover the panel too and begin below the
     stack. A stack that is too high scrolls above their title (ERR-8). */
  .over-settings {
    z-index: 4;
    grid-row: 1 / -1;
    max-height: calc(100dvh - var(--least-settings));
  }

  .notices {
    display: grid;
    flex: none;
    gap: 0.5rem;
    padding: 0.5rem;
  }
</style>
