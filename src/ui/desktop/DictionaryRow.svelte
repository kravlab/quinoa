<!--
@component One dictionary in the dictionary settings: its name, and how far its
import is, or why it has failed (DICT-7, DICT-8, DICT-25).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { DictionaryRow } from "../../core/dictionaries/dictionaries.ts";
  import { t } from "../shared/messages.ts";
  import { importFailedText } from "../shared/report-text.ts";
  import { cancelImportCommand } from "./bindings.ts";
  import Button from "./Button.svelte";
  import InlineReport from "./InlineReport.svelte";

  let { row, commands }: { row: DictionaryRow; commands: Commands } = $props();
  const id = $props.id();
</script>

<!-- A group, so that the name tells the controls of several rows apart. -->
<div class="row" role="group" aria-labelledby={id}>
  <span {id} class="name">{row.name}</span>
  {#if row.state === "importing"}
    <progress aria-label={t("dictionaries.progress")} value={row.progress}
    ></progress>
    <Button onclick={() => commands.run(cancelImportCommand(row.id))}>
      {t("dictionaries.cancel")}
    </Button>
  {:else if row.state === "failed"}
    <InlineReport
      report={row.failure}
      text={importFailedText(row.failure)}
      {commands}
    />
  {/if}
</div>

<style>
  .row {
    display: grid;
    /* A long name breaks instead of widening the panel. */
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
    gap: 0.5rem;
  }

  .name {
    font-weight: 600;
    /* A name may be one long word. */
    overflow-wrap: anywhere;
  }

  progress {
    width: 100%;
    accent-color: var(--accent);
  }
</style>
