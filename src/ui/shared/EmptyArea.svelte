<!--
@component What the video area shows while no video is open: the name of the app,
why the last video did not open (ERR-4), and the way to open one.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Commands } from "../../core/commands.ts";
  import type { OpenFailure } from "../../core/player.ts";
  import { SHARED_BUTTONS } from "./control-commands.ts";
  import Button from "./controls/Button.svelte";
  import { t } from "./messages.ts";
  import { reportText } from "./report-text.ts";

  let {
    failure,
    commands,
    corner,
  }: {
    failure: OpenFailure | null;
    commands: Commands;
    /** What stands in the bottom right corner: the app menu with its button. */
    corner?: Snippet;
  } = $props();
</script>

<div class="empty" data-testid="empty-area">
  <h1>{t("app.name")}</h1>
  <!-- Its action, "Open file", is the button that is here anyway (OPEN-7). -->
  {#if failure}<p>{reportText(failure)}</p>{/if}
  <Button primary onclick={() => commands.run(SHARED_BUTTONS.openFile)}>
    {t("command.app.open-file")}
  </Button>
  {#if corner}<div class="corner">{@render corner()}</div>{/if}
</div>

<style>
  /* The name stands where a film has its subtitles, and in their colour. */
  .empty {
    display: grid;
    align-content: end;
    justify-items: center;
    gap: 1.25rem;
    box-sizing: border-box;
    height: 100%;
    padding: 1.5rem 1.5rem 14vh;
    text-align: center;
  }

  /* Holds the open menu too, which stands right above it. The room around the
     button is that of the control panel. */
  .corner {
    position: absolute;
    right: 0;
    bottom: 0;
    padding: 0.5rem 0.75rem;
  }

  h1 {
    margin: 0;
    color: var(--accent);
    font-size: clamp(2.25rem, 7vw, 4rem);
    font-weight: 600;
    line-height: 1.1;
  }

  p {
    max-width: 36rem;
    margin: 0;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }
</style>
