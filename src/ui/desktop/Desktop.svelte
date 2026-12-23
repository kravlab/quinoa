<!-- @component The desktop UI, for mouse and keyboard (UI-1). -->
<script lang="ts">
  import type { App } from "../../core/app.ts";
  import { commandOfKey } from "./bindings.ts";
  import ControlPanel from "./ControlPanel.svelte";
  import EmptyArea from "./EmptyArea.svelte";
  import Notice from "./Notice.svelte";
  import Picture from "./Picture.svelte";

  let { app }: { app: App } = $props();
  const playbackSession = $derived(app.player.playbackSession);
  const openFailure = $derived(app.player.openFailure);
  const notices = $derived(app.notices.visible);

  /**
   * Runs the command of a key while a video is open, whatever is focused. The
   * browser then does nothing with the key: Space would also press a button.
   */
  function onkeydown(event: KeyboardEvent) {
    const command = $playbackSession && commandOfKey(event);
    if (!command) return;
    // Also for the repeats of a held key, or the last one presses the button.
    event.preventDefault();
    if (!event.repeat) app.commands.run(command);
  }
</script>

<svelte:window {onkeydown} />

<main data-ui="desktop">
  <div class="video-area" data-testid="video-area">
    {#if $playbackSession}
      <Picture playbackSession={$playbackSession} />
    {:else}
      <EmptyArea failure={$openFailure} commands={app.commands} />
    {/if}
    <!-- After the picture, to lie over it. The list is a new one each time, so
         the key keeps every Notice and its timer. -->
    <div class="notices">
      {#each $notices as notice (notice.id)}
        <Notice
          {notice}
          commands={app.commands}
          onclose={() => app.notices.close(notice.id)}
        />
      {/each}
    </div>
  </div>
  {#if $playbackSession}
    <ControlPanel playbackSession={$playbackSession} commands={app.commands} />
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

    color-scheme: dark;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    height: 100dvh;
    background: var(--screen);
    color: var(--text);
    font:
      1rem/1.45 system-ui,
      sans-serif;
  }

  /* The one mark of the keyboard focus, for every control of every component. */
  main :global(:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .video-area {
    position: relative;
    min-width: 0;
  }

  .notices {
    position: absolute;
    top: 0;
    right: 0;
    display: grid;
    gap: 0.5rem;
    box-sizing: border-box;
    width: min(27rem, 100%);
    max-height: 100%;
    padding: 1rem;
    overflow-y: auto;
    /* Only the Notices themselves take the pointer from the picture. */
    pointer-events: none;
  }
</style>
