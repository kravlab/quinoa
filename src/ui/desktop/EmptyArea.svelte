<!--
@component What the video area shows while no video is open: the name of the app,
why the last video did not open (ERR-4), and the way to open one.
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { OpenFailure } from "../../core/player.ts";
  import { t } from "../shared/messages.ts";
  import { reportText } from "../shared/report-text.ts";
  import { BUTTONS } from "./bindings.ts";
  import Button from "./Button.svelte";

  let {
    failure,
    commands,
  }: { failure: OpenFailure | null; commands: Commands } = $props();
</script>

<div class="empty" data-testid="empty-area">
  <h1>{t("app.name")}</h1>
  <!-- Its action, "Open file", is the button that is here anyway (OPEN-7). -->
  {#if failure}<p>{reportText(failure)}</p>{/if}
  <Button primary onclick={() => commands.run(BUTTONS.openFile)}>
    {t("command.app.open-file")}
  </Button>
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
