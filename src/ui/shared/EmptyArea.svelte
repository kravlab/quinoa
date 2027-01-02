<!--
@component What the video area shows while no video is open: the name of the app,
why the last video did not open (ERR-4), and the way to open one.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { App } from "../../core/app.ts";
  import { actionsOf } from "../../core/code-actions.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { OpenFailure } from "../../core/player.ts";
  import { SHARED_BUTTONS } from "./control-commands.ts";
  import Button from "./controls/Button.svelte";
  import { t } from "./messages.ts";
  import { reportText } from "./report-text.ts";

  let {
    failure,
    oldFormats,
    commands,
    corner,
  }: {
    failure: OpenFailure | null;
    oldFormats: App["oldFormats"];
    commands: Commands;
    /** What stands in the bottom right corner: the app menu with its button. */
    corner?: Snippet;
  } = $props();
  const offered = $derived(oldFormats.offered);
  // Not `state`, which as a store would take the name of the rune.
  const decoderState = $derived(oldFormats.state);
  const downloading = $derived($decoderState === "downloading");
  /**
   * Whether the question is on the screen; a failure goes before it, never both.
   * It stays while the decoder downloads, wherever that was started, so that
   * nothing moves when its button is pressed.
   */
  const offer = $derived(!failure && ($offered || downloading));
  /**
   * What the code of the failure offers to do about it, besides "Open file". So
   * far only a missing decoder has such a thing (ADR 0005).
   */
  const remedies = $derived(
    (failure ? actionsOf(failure) : []).filter(
      ({ id }) => id !== SHARED_BUTTONS.openFile.id,
    ),
  );
  /** Whether there is anything to say or to press about the decoder. */
  const aboutDecoder = $derived(offer || remedies.length > 0);
</script>

<div class="empty" data-testid="empty-area">
  <h1>{t("app.name")}</h1>
  <!-- The action "Open file" is the button that is here anyway (OPEN-7). -->
  {#if failure}<p>{reportText(failure)}</p>{/if}
  {#if offer}<p>{t("old-formats.offer")}</p>{/if}
  <div class="actions">
    <div class={["decoder", { whole: offer, unused: !aboutDecoder }]}>
      <!-- Hidden and not gone while it downloads: it keeps its room. -->
      <div class={["choices", { away: downloading }]}>
        {#each remedies as call (call.id)}
          <Button primary onclick={() => commands.run(call)}>
            {t(`command.${call.id}`)}
          </Button>
        {:else}
          {#if offer}
            <Button
              onclick={() => commands.run(SHARED_BUTTONS.downloadDecoder)}
            >
              {t("command.app.download-decoder")}
            </Button>
            <Button onclick={() => commands.run(SHARED_BUTTONS.declineDecoder)}>
              {t("old-formats.decline")}
            </Button>
          {/if}
        {/each}
      </div>
      <!-- Always there, so that a screen reader tells what comes into it. Not
           `status`, the role of a warning Notice, and no paragraph while it is
           empty. -->
      <div class="status" aria-live="polite" data-testid="download-status">
        {aboutDecoder && downloading ? t("old-formats.downloading") : ""}
      </div>
    </div>
    <Button
      primary={remedies.length === 0}
      onclick={() => commands.run(SHARED_BUTTONS.openFile)}
    >
      {t("command.app.open-file")}
    </Button>
  </div>
  {#if corner}<div class="corner">{@render corner()}</div>{/if}
</div>

<style>
  /* The name stands where a film has its subtitles, and in their colour. A screen
     too low for all of it scrolls, from the name on. */
  .empty {
    display: grid;
    align-content: safe end;
    justify-items: center;
    gap: 1.25rem;
    box-sizing: border-box;
    height: 100%;
    padding: 1.5rem 1.5rem 14vh;
    overflow-y: auto;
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

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1.25rem 0.75rem;
  }

  /* The buttons about the decoder and what is said in their place, on one spot. */
  .decoder {
    display: grid;
    justify-items: center;
  }

  .decoder > * {
    grid-area: 1 / 1;
  }

  .status {
    align-self: center;
  }

  /* A line of its own, above "Open file". */
  .whole {
    flex-basis: 100%;
  }

  /* Takes no room, and leaves no gap before "Open file". */
  .unused {
    position: absolute;
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.75rem;
  }

  .away {
    visibility: hidden;
  }
</style>
