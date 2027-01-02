<!-- @component The desktop UI, for mouse and keyboard (UI-1). -->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import AppMenu from "../shared/controls/AppMenu.svelte";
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
  import { commandOfKey, repeatsWhileHeld } from "./bindings.ts";
  import ControlPanel from "./ControlPanel.svelte";
  import Notice from "./Notice.svelte";
  import { PanelVisibility } from "./panel-visibility.ts";
  import SidePanel from "./SidePanel.svelte";
  import TranslationPopUp from "./TranslationPopUp.svelte";

  let { app }: { app: App } = $props();
  const openFailure = $derived(app.player.openFailure);
  const sound = $derived(app.player.sound);

  const panel = new PanelVisibility();
  const view = new PlayerView(
    () => app,
    panel,
    () => panel.show(),
  );
  const { covered, subtitlesMenu } = view;

  /**
   * Runs the command of a key while a video is open, whatever is focused. The
   * browser then does nothing with the key: Space would also press a button.
   * With no video only Esc is taken, and only to close an open panel (PLAY-16):
   * the other keys have nothing to act on there.
   */
  function onkeydown(event: KeyboardEvent) {
    const command = commandOfKey(event);
    if (!command) return;
    if (
      !view.playbackSession &&
      !(command.id === "app.escape" && view.openPanel)
    ) {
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

<main
  data-ui="desktop"
  class={{ idle: !panel.shown }}
  style:--panel={PANEL_COLOUR}
>
  <div class="video-area" data-testid="video-area">
    {#if view.playbackSession}
      <Picture playbackSession={view.playbackSession} />
      <SubtitleLayer
        playbackSession={view.playbackSession}
        commands={app.commands}
        coveredBottom={covered.bottom}
        coveredTop={covered.top}
      />
      {#if view.popUp}
        <TranslationPopUp
          popUp={view.popUp}
          dictionaries={app.dictionaries}
          commands={app.commands}
        />
      {/if}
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
  <!-- A new frame for each panel, so that its content scrolls from the top. -->
  {#if view.contentPanel}
    {#key view.contentPanel}
      <SidePanel
        title={t(`${view.contentPanel}.title`)}
        commands={app.commands}
      >
        <PanelContent panel={view.contentPanel} {app} />
      </SidePanel>
    {/key}
  {/if}
  <!-- What the app has to say, after the picture to lie over it, and above the
       panel, which never covers it. -->
  <div class="messages">
    <div class="notices" bind:borderBoxSize={covered.noticesSize}>
      <NoticeStack notices={app.notices} commands={app.commands} {Notice} />
    </div>
    {#if view.playbackSession}
      <PlaybackFailure
        playbackSession={view.playbackSession}
        commands={app.commands}
      />
    {/if}
  </div>
  {#if view.playbackSession && panel.shown}
    <div class="controls" bind:borderBoxSize={covered.panelSize}>
      <ControlPanel
        playbackSession={view.playbackSession}
        sound={$sound}
        fullscreen={app.fullscreen}
        commands={app.commands}
        {subtitlesMenu}
        coveredTop={covered.top}
        {appMenu}
      />
    </div>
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
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    height: 100dvh;
  }

  /* The pointer goes with the panel, also off what has a cursor of its own. */
  .idle,
  .idle :global(*) {
    cursor: none;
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
    flex: none;
    align-self: flex-end;
    box-sizing: border-box;
    width: min(27rem, 100%);
    padding: 1rem;
  }
</style>
