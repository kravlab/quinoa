<!-- @component The mobile UI, for touch (UI-1). -->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import AppMenu from "../shared/controls/AppMenu.svelte";
  import { offerSignAndColon } from "../shared/controls/sign-and-colon.ts";
  import EmptyArea from "../shared/EmptyArea.svelte";
  import FeedbackMessage from "../shared/FeedbackMessage.svelte";
  import { t } from "../shared/messages.ts";
  import NoticeStack from "../shared/notices/NoticeStack.svelte";
  import { PANEL_COLOUR } from "../shared/panel-colour.ts";
  import PanelContent from "../shared/PanelContent.svelte";
  import Picture from "../shared/Picture.svelte";
  import { PlayerView } from "../shared/player-view.svelte.ts";
  import PlaybackFailure from "../shared/reports/PlaybackFailure.svelte";
  import SubtitleLayer from "../shared/SubtitleLayer.svelte";
  import "../shared/theme.css";
  import { BUTTONS } from "./bindings.ts";
  import ControlPanel from "./ControlPanel.svelte";
  import FullScreenView from "./FullScreenView.svelte";
  import Notice from "./Notice.svelte";
  import { PanelVisibility } from "./panel-visibility.ts";
  import { closeOnSystemBack } from "./system-back.ts";
  import "./touch.css";
  import TranslationSheet from "./TranslationSheet.svelte";

  let { app }: { app: App } = $props();
  const openFailure = $derived(app.player.openFailure);
  const sound = $derived(app.player.sound);

  const panel = new PanelVisibility();
  // The numeric keyboard of a phone may have neither key (PLAY-13).
  offerSignAndColon();
  const view = new PlayerView(() => app, panel, showPanel);
  const { covered, subtitlesMenu } = view;
  /** Whether a full-screen view hides the player: every panel but the app menu. */
  const viewOpen = $derived(view.contentPanel !== null);
  /** The size of the Translation pop-up, whose height follows what it shows. */
  let sheetSize = $state.raw<ResizeObserverSize[]>();
  // The subtitles stay above the Translation pop-up, which lies over the panel,
  // where that is higher than the panel (POP-25).
  const coveredBottom = $derived(
    Math.max(covered.bottom, view.popUp ? (sheetSize?.[0]?.blockSize ?? 0) : 0),
  );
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
    if (view.openPanel === "menu") return closeOnBack(closePanel);
  });
  /** Brings the control panel in sight: a full-screen view would hide it. */
  function showPanel() {
    closePanel();
    panel.show();
  }
</script>

<svelte:window
  ontouchstartcapture={panel.ontouchstart}
  onpointerdowncapture={panel.onpointerdown}
/>

<main data-ui="mobile" style:--panel={PANEL_COLOUR}>
  <!-- `inert` here and on the panel: a full-screen view hides the player, which goes
       on behind it (UI-9). -->
  <div class="video-area" data-testid="video-area" inert={viewOpen}>
    {#if view.playbackSession}
      <!-- Takes a tap on the video, which only shows the panel (PLAY-28). The
           Words lie in the subtitle layer, which lets a tap beside them through. -->
      <div role="presentation" onclick={() => panel.show()}>
        <Picture playbackSession={view.playbackSession} />
      </div>
      <SubtitleLayer
        playbackSession={view.playbackSession}
        commands={app.commands}
        {coveredBottom}
        coveredTop={covered.top}
      />
      <FeedbackMessage playbackSession={view.playbackSession} />
    {:else}
      <EmptyArea
        failure={$openFailure}
        oldFormats={app.oldFormats}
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
      <NoticeStack notices={app.notices} commands={app.commands} {Notice} />
    </div>
    <!-- Part of the player and no Notice, so a full-screen view hides it too. -->
    {#if view.playbackSession && !viewOpen}
      <PlaybackFailure
        playbackSession={view.playbackSession}
        commands={app.commands}
      />
    {/if}
  </div>
  {#if view.playbackSession && panel.shown}
    <div
      class="controls"
      inert={viewOpen}
      bind:borderBoxSize={covered.panelSize}
    >
      <ControlPanel
        playbackSession={view.playbackSession}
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
  {#if view.popUp}
    <TranslationSheet
      popUp={view.popUp}
      dictionaries={app.dictionaries}
      commands={app.commands}
      bind:size={sheetSize}
    />
  {/if}
  <!-- A new view for each panel: its title takes the focus and it scrolls from the
       top. -->
  {#if view.contentPanel}
    {#key view.contentPanel}
      <FullScreenView
        title={t(`${view.contentPanel}.title`)}
        commands={app.commands}
        coveredTop={covered.top}
        {closeOnBack}
      >
        <PanelContent panel={view.contentPanel} {app} />
      </FullScreenView>
    {/key}
  {/if}
</main>

{#snippet appMenu()}
  <AppMenu
    openPanel={app.openPanel}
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
