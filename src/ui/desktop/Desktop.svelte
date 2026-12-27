<!-- @component The desktop UI, for mouse and keyboard (UI-1). -->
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
  import { commandOfKey, repeatsWhileHeld } from "./bindings.ts";
  import ControlPanel from "./ControlPanel.svelte";
  import DictionarySettings from "./DictionarySettings.svelte";
  import Notice from "./Notice.svelte";
  import { PanelVisibility } from "./panel-visibility.ts";
  import SidePanel from "./SidePanel.svelte";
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
  const installAvailable = $derived(app.installAvailable);

  const panel = new PanelVisibility();
  const subtitlesMenu = new SubtitlesMenuState();
  const covered = new CoveredEdges(panel, () => $notices.length > 0);
  // A video that is paused, ended or failed keeps its panel, and so does an open
  // Translation pop-up, also until the browser reports its pause (PLAY-10).
  const mayHide = $derived(playing && !$popUp);
  $effect(() => {
    if (mayHide) return panel.whilePlaying();
  });
  // Opens the Encoding item that core is asked for (ERR-12).
  $effect(() => {
    if (!$playbackSession) return;
    return followEncodingRequests($playbackSession, panel, subtitlesMenu);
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

<main
  data-ui="desktop"
  class={{ idle: !panel.shown }}
  style:--panel={PANEL_COLOUR}
>
  <div class="video-area" data-testid="video-area">
    {#if $playbackSession}
      <Picture playbackSession={$playbackSession} />
      <SubtitleLayer
        playbackSession={$playbackSession}
        commands={app.commands}
        coveredBottom={covered.bottom}
        coveredTop={covered.top}
      />
      {#if $popUp}
        <TranslationPopUp
          popUp={$popUp}
          dictionaries={app.dictionaries}
          commands={app.commands}
        />
      {/if}
      <FeedbackMessage playbackSession={$playbackSession} />
    {:else}
      <EmptyArea
        failure={$openFailure}
        commands={app.commands}
        corner={appMenu}
      />
    {/if}
  </div>
  {#if $openPanel === "dictionaries"}
    <DictionarySettings
      dictionaries={app.dictionaries}
      installAvailable={$installAvailable}
      commands={app.commands}
    />
  {:else if $openPanel === "settings"}
    <SidePanel title={t("settings.title")} commands={app.commands}>
      <SettingsContent uiChoice={app.uiChoice} commands={app.commands} />
    </SidePanel>
  {:else if $openPanel === "about"}
    <SidePanel title={t("about.title")} commands={app.commands}>
      <AboutContent buildVersion={app.buildVersion} />
    </SidePanel>
  {/if}
  <!-- What the app has to say, after the picture to lie over it, and above the
       panel, which never covers it. -->
  <div class="messages">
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
    {#if $playbackSession}
      <PlaybackFailure
        playbackSession={$playbackSession}
        commands={app.commands}
      />
    {/if}
  </div>
  {#if $playbackSession && panel.shown}
    <div class="controls" bind:borderBoxSize={covered.panelSize}>
      <ControlPanel
        playbackSession={$playbackSession}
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
    installAvailable={app.installAvailable}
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
