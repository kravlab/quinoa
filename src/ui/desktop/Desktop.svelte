<!-- @component The desktop UI, for mouse and keyboard (UI-1). -->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import { read } from "../../core/observable.ts";
  import FeedbackMessage from "../shared/FeedbackMessage.svelte";
  import SubtitleLayer from "../shared/SubtitleLayer.svelte";
  import { commandOfKey, repeatsWhileHeld } from "./bindings.ts";
  import ControlPanel from "./ControlPanel.svelte";
  import DictionarySettings from "./DictionarySettings.svelte";
  import EmptyArea from "./EmptyArea.svelte";
  import Notice from "./Notice.svelte";
  import { PanelVisibility } from "./panel-visibility.svelte.ts";
  import Picture from "./Picture.svelte";
  import PlaybackFailure from "./PlaybackFailure.svelte";
  import { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";
  import TranslationPopUp from "./TranslationPopUp.svelte";

  let { app }: { app: App } = $props();
  const playbackSession = $derived(app.player.playbackSession);
  const openFailure = $derived(app.player.openFailure);
  const sound = $derived(app.player.sound);
  const notices = $derived(app.notices.visible);
  const playback = $derived($playbackSession?.playback);
  const playing = $derived($playback?.paused === false);
  const popUp = $derived($playbackSession?.popUp);
  const openPanel = $derived(app.openPanel);
  const dictionariesUnavailable = $derived(app.dictionaries.unavailable);

  const panel = new PanelVisibility();
  const subtitlesMenu = new SubtitlesMenuState();
  /** The size of what holds the panel, whose height follows the window's width. */
  let panelSize = $state.raw<ResizeObserverSize[]>();
  // The subtitles stay above the panel while it is shown (PLAY-11).
  const coveredBottom = $derived(
    panel.shown ? (panelSize?.[0]?.blockSize ?? 0) : 0,
  );
  /** The size of the stack of Notices, which has its padding also when empty. */
  let noticesSize = $state.raw<ResizeObserverSize[]>();
  // Track 2 and the Subtitles menu stay below the stack while a Notice is shown
  // (ERR-8). The inline playback failure is no Notice.
  const coveredTop = $derived(
    $notices.length > 0 ? (noticesSize?.[0]?.blockSize ?? 0) : 0,
  );
  // A video that is paused, ended or failed keeps its panel, and so does an open
  // Translation pop-up, also until the browser reports its pause (PLAY-10).
  const mayHide = $derived(playing && !$popUp);
  $effect(() => {
    if (mayHide) return panel.whilePlaying();
  });
  // Opens the Encoding item that core was asked for (ERR-12). What is there
  // when the UI begins to follow a session was asked for before: it is old.
  $effect(() => {
    const requests = $playbackSession?.encodingRequest;
    if (!requests) return;
    const old = read(requests);
    return requests.subscribe((request) => {
      if (!request || request === old) return;
      panel.show();
      subtitlesMenu.openList(request.track, "encoding");
    });
  });

  /**
   * Runs the command of a key while a video is open, whatever is focused. The
   * browser then does nothing with the key: Space would also press a button.
   * With no video only Esc is taken, and only to close an open panel (PLAY-16):
   * the other keys have nothing to act on there.
   */
  function onkeydown(event: KeyboardEvent) {
    const command = commandOfKey(event);
    if (!command) return;
    if (!$playbackSession && !(command.id === "app.escape" && $openPanel)) {
      return;
    }
    // Also for the repeats of a held key, or the last one presses the button.
    event.preventDefault();
    if (!event.repeat || repeatsWhileHeld(command.id)) {
      app.commands.run(command);
    }
  }
</script>

<svelte:window
  {onkeydown}
  onkeydowncapture={panel.onkey}
  onpointermovecapture={panel.onpointer}
  onpointerdowncapture={panel.onpointer}
  onpointerupcapture={panel.onpointer}
  onpointercancelcapture={panel.onpointer}
  onwheelcapture={panel.onwheel}
/>

<main data-ui="desktop" class={{ idle: !panel.shown }}>
  <div class="video-area" data-testid="video-area">
    {#if $playbackSession}
      <Picture playbackSession={$playbackSession} />
      <SubtitleLayer
        playbackSession={$playbackSession}
        commands={app.commands}
        {coveredBottom}
        {coveredTop}
      />
      {#if $popUp}
        <TranslationPopUp
          popUp={$popUp}
          dictionariesUnavailable={$dictionariesUnavailable}
          commands={app.commands}
        />
      {/if}
      <FeedbackMessage playbackSession={$playbackSession} />
    {:else}
      <EmptyArea failure={$openFailure} commands={app.commands} />
    {/if}
  </div>
  {#if $openPanel === "dictionaries"}
    <DictionarySettings
      dictionaries={app.dictionaries}
      commands={app.commands}
    />
  {/if}
  <!-- What the app has to say, after the picture to lie over it, and above the
       panel, which never covers it. -->
  <div class="messages">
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
    {#if $playbackSession}
      <PlaybackFailure
        playbackSession={$playbackSession}
        commands={app.commands}
      />
    {/if}
  </div>
  {#if $playbackSession && panel.shown}
    <div class="controls" bind:borderBoxSize={panelSize}>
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
</main>

<style>
  :global(html) {
    background: #000000;
  }

  :global(body) {
    margin: 0;
  }

  /* The dark theme is the only one (UI-11). */
  main {
    --screen: #000000;
    --panel: #1b1d22;
    --raised: #2a2d34;
    --line: #4a4f5a;
    --text: #f1f1ee;
    /* The yellow of film subtitles. */
    --accent: #ffd83d;
    --error: #ff8f80;
    /* The text of what cannot be used just now. */
    --muted: #8b8f99;

    color-scheme: dark;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    height: 100dvh;
    background: var(--screen);
    color: var(--text);
    font:
      1rem/1.45 system-ui,
      sans-serif;
  }

  /* The pointer goes with the panel, also off what has a cursor of its own. */
  .idle,
  .idle :global(*) {
    cursor: none;
  }

  /* The one mark of the keyboard focus, for every control of every component. */
  main :global(:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  /* The sliders, which differ in size only. `:where` keeps the weight low, so
     that the cursor of a disabled one wins. */
  main :global(:where(input[type="range"])) {
    height: 1.5rem;
    margin: 0;
    accent-color: var(--accent);
    cursor: pointer;
  }

  main :global(:where(input[type="range"]):focus-visible) {
    border-radius: 0.375rem;
  }

  /* The whole window, under the panel too: it lies over the video (PLAY-10), so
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

  /* The first row, which ends where the panel begins. A window too low for all
     of it scrolls. */
  .messages {
    position: relative;
    grid-area: 1 / 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
    /* Only the messages themselves take the pointer from the picture. */
    pointer-events: none;
  }

  .notices {
    display: grid;
    flex: none;
    align-self: flex-end;
    gap: 0.5rem;
    box-sizing: border-box;
    width: min(27rem, 100%);
    padding: 1rem;
  }
</style>
