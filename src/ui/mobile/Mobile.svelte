<!-- @component The mobile UI, for touch (UI-1). -->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import AppMenu from "../shared/controls/AppMenu.svelte";
  import { CoveredEdges } from "../shared/covered-edges.svelte.ts";
  import EmptyArea from "../shared/EmptyArea.svelte";
  import FeedbackMessage from "../shared/FeedbackMessage.svelte";
  import { t } from "../shared/messages.ts";
  import NoticeStack from "../shared/notices/NoticeStack.svelte";
  import { PANEL_COLOUR } from "../shared/panel-colour.ts";
  import Picture from "../shared/Picture.svelte";
  import PlaybackFailure from "../shared/reports/PlaybackFailure.svelte";
  import AboutContent from "../shared/settings/AboutContent.svelte";
  import SettingsContent from "../shared/settings/SettingsContent.svelte";
  import SubtitleLayer from "../shared/SubtitleLayer.svelte";
  import { followEncodingRequests } from "../shared/subtitles-menu/encoding-requests.ts";
  import { SubtitlesMenuState } from "../shared/subtitles-menu/subtitles-menu.svelte.ts";
  import "../shared/theme.css";
  import { BUTTONS } from "./bindings.ts";
  import ControlPanel from "./ControlPanel.svelte";
  import DictionarySettings from "./DictionarySettings.svelte";
  import FullScreenView from "./FullScreenView.svelte";
  import Notice from "./Notice.svelte";
  import { PanelVisibility } from "./panel-visibility.ts";
  import { closeOnSystemBack } from "./system-back.ts";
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
  const installAvailable = $derived(app.installAvailable);
  /** Whether a full-screen view hides the player: every panel but the app menu. */
  const viewOpen = $derived($openPanel !== null && $openPanel !== "menu");

  const panel = new PanelVisibility();
  const subtitlesMenu = new SubtitlesMenuState();
  const covered = new CoveredEdges(panel, () => $notices.length > 0);
  /** The size of the Translation pop-up, whose height follows what it shows. */
  let sheetSize = $state.raw<ResizeObserverSize[]>();
  // The subtitles stay above the Translation pop-up, which lies over the panel,
  // where that is higher than the panel (POP-25).
  const coveredBottom = $derived(
    Math.max(covered.bottom, $popUp ? (sheetSize?.[0]?.blockSize ?? 0) : 0),
  );
  // A video that is paused, ended or failed keeps its panel, and so does an open
  // Translation pop-up, also until the browser reports its pause (PLAY-10).
  const mayHide = $derived(playing && !$popUp);
  $effect(() => {
    if (mayHide) return panel.whilePlaying();
  });
  /**
   * `closeOnSystemBack` for what is open over a playing video. A Back that closes
   * it is input (PLAY-10), and no event of the window tells of it.
   */
  const closeOnBack: typeof closeOnSystemBack = (close) =>
    closeOnSystemBack(() => {
      close();
      panel.input();
    });
  /** Closes the app menu or the full-screen view, whichever is open. */
  const closePanel = () => app.commands.run(BUTTONS.closePanel);
  // Here and not in the control panel, as the empty video area has the menu too.
  // A full-screen view watches for its Back itself (UI-12).
  $effect(() => {
    if ($openPanel === "menu") return closeOnBack(closePanel);
  });
  /** Brings the control panel in sight: a full-screen view would hide it. */
  function showPanel() {
    closePanel();
    panel.show();
  }

  // Opens the Encoding item that core is asked for, which a Notice over a
  // full-screen view can do too (ERR-12).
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
  <!-- `inert` here and on the panel: a full-screen view hides the player, which goes
       on behind it (UI-9). -->
  <div class="video-area" data-testid="video-area" inert={viewOpen}>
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
        coveredTop={covered.top}
      />
      <FeedbackMessage playbackSession={$playbackSession} />
    {:else}
      <EmptyArea
        failure={$openFailure}
        commands={app.commands}
        corner={appMenu}
      />
    {/if}
  </div>
  <!-- What the app has to say, after the picture to lie over it, and above the
       panel and the Translation pop-up, which never cover it. -->
  <div
    class={["messages", { "over-view": viewOpen }]}
    style:--covered-bottom="{coveredBottom}px"
  >
    <div class="notices" bind:borderBoxSize={covered.noticesSize}>
      <NoticeStack notices={app.notices}>
        {#snippet item(notice, onclose)}
          <Notice
            {notice}
            installAvailable={$installAvailable}
            commands={app.commands}
            {onclose}
          />
        {/snippet}
      </NoticeStack>
    </div>
    <!-- Part of the player and no Notice, so a full-screen view hides it too. -->
    {#if $playbackSession && !viewOpen}
      <PlaybackFailure
        playbackSession={$playbackSession}
        commands={app.commands}
      />
    {/if}
  </div>
  {#if $playbackSession && panel.shown}
    <div
      class="controls"
      inert={viewOpen}
      bind:borderBoxSize={covered.panelSize}
    >
      <ControlPanel
        playbackSession={$playbackSession}
        sound={$sound}
        fullscreen={app.fullscreen}
        commands={app.commands}
        {subtitlesMenu}
        coveredTop={covered.top}
        {closeOnBack}
        {appMenu}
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
  {#if $openPanel === "dictionaries"}
    <DictionarySettings
      dictionaries={app.dictionaries}
      installAvailable={$installAvailable}
      commands={app.commands}
      coveredTop={covered.top}
      {closeOnBack}
    />
  {:else if $openPanel === "settings"}
    <FullScreenView
      title={t("settings.title")}
      commands={app.commands}
      coveredTop={covered.top}
      {closeOnBack}
    >
      <SettingsContent uiChoice={app.uiChoice} commands={app.commands} />
    </FullScreenView>
  {:else if $openPanel === "about"}
    <FullScreenView
      title={t("about.title")}
      commands={app.commands}
      coveredTop={covered.top}
      {closeOnBack}
    >
      <AboutContent buildVersion={app.buildVersion} />
    </FullScreenView>
  {/if}
</main>

{#snippet appMenu()}
  <AppMenu
    openPanel={app.openPanel}
    installAvailable={app.installAvailable}
    commands={app.commands}
    coveredTop={covered.top}
  />
{/snippet}

<style>
  main {
    /* What a finger can hit: the least size of every control (UI-11). */
    --control-size: 48px;
    /* What a high stack of Notices leaves to a full-screen view: its title with
       Back, and one more control. */
    --least-view: 9rem;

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

  /* Over a full-screen view, which covers the panel too and begins below the stack.
     A stack that is too high scrolls above its title (ERR-8). */
  .over-view {
    z-index: 4;
    grid-row: 1 / -1;
    max-height: calc(100dvh - var(--least-view));
  }

  .notices {
    flex: none;
    padding: 0.5rem;
  }
</style>
