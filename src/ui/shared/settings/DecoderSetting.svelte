<!--
@component The part of Settings about the decoder of old video formats: how the
device stands with it, and the one button to download or to remove it (ADR 0005).
A device that cannot convert, or that has not been looked at yet, has no part.
-->
<script lang="ts">
  import type { App } from "../../../core/app.ts";
  import type { Commands } from "../../../core/commands.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import { t } from "../messages.ts";

  let {
    oldFormats,
    commands,
  }: { oldFormats: App["oldFormats"]; commands: Commands } = $props();
  // Not `state`, which as a store would take the name of the rune.
  const decoderState = $derived(oldFormats.state);
  const id = $props.id();

  /** Does what the button says now; nothing while the decoder downloads. */
  function press() {
    if ($decoderState === "downloading") return;
    commands.run(
      $decoderState === "present"
        ? SHARED_BUTTONS.removeDecoder
        : SHARED_BUTTONS.downloadDecoder,
    );
  }
</script>

{#if $decoderState !== "checking" && $decoderState !== "unavailable"}
  <div
    class="decoder"
    role="group"
    aria-labelledby="{id}-title"
    aria-describedby="{id}-note"
  >
    <h3 id="{id}-title">{t("settings.decoder")}</h3>
    <p id="{id}-note">{t("settings.decoder-note")}</p>
    <div class="row">
      <!-- Told to a screen reader at each change. Not `status`, which is the
           role of a warning Notice. -->
      <p aria-live="polite" data-testid="decoder-status">
        {t(`settings.decoder.${$decoderState}`)}
      </p>
      <!-- Unusable and not `disabled` while it downloads, so it keeps the focus. -->
      <Button aria-disabled={$decoderState === "downloading"} onclick={press}>
        {$decoderState === "present"
          ? t("settings.decoder-remove")
          : t("command.app.download-decoder")}
      </Button>
    </div>
  </div>
{/if}

<style>
  .decoder {
    display: grid;
    gap: 0.75rem;
    /* Sets it apart from the part above. */
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
  }

  h3,
  p {
    margin: 0;
  }

  h3 {
    font-size: 1rem;
  }

  /* A narrow panel puts the button below the state. */
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.75rem;
  }
</style>
