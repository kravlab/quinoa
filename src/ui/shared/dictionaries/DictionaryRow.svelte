<!--
@component One dictionary in the dictionary settings: its name, and how far its
import is, or why it has failed (DICT-7, DICT-8); once it is imported, what can be
done with it, that it is damaged if it is, and that it has no word forms if they
could not be made (DICT-20, DICT-24, DICT-25, DICT-32).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import {
    isStored,
    type DictionaryRow,
  } from "../../../core/dictionaries/dictionary-list.ts";
  import {
    cancelImportCommand,
    setEnabledCommand,
  } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import Icon from "../controls/Icon.svelte";
  import { t } from "../messages.ts";
  import { importFailedText } from "../report-text.ts";
  import InlineReport from "../reports/InlineReport.svelte";
  import MoveButtons from "./MoveButtons.svelte";
  import RemoveButton from "./RemoveButton.svelte";

  let {
    row,
    rows,
    commands,
  }: {
    row: DictionaryRow;
    /** The whole list, which the row has its place in. */
    rows: readonly DictionaryRow[];
    commands: Commands;
  } = $props();
  const id = $props.id();
</script>

<!-- A group, so that the name tells the controls of several rows apart. -->
<div class="row" role="group" aria-labelledby={id}>
  <div class="title">
    <span {id} class="name">{row.name ?? t("dictionaries.unknown")}</span>
    {#if isStored(row)}
      <MoveButtons id={row.id} {rows} {commands} />
    {/if}
  </div>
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
  {:else}
    {#if row.damaged}
      <InlineReport report={row.damaged} {commands} />
    {/if}
    {#if row.state === "imported" && row.withoutForms}
      <InlineReport
        report={row.withoutForms}
        text={t("dictionaries.without-forms")}
        {commands}
      />
    {/if}
    <div class="actions">
      <!-- One damaged at the start has no Tab, enabled or not (DICT-20). -->
      {#if row.state === "imported"}
        <!-- Pressed while it is enabled, so its name stays the same. -->
        <Button
          aria-pressed={row.enabled}
          onclick={() => commands.run(setEnabledCommand(row.id, !row.enabled))}
        >
          <span class="toggle">
            <Icon name={row.enabled ? "on" : "off"} />
            {t("dictionaries.enabled")}
          </span>
        </Button>
      {/if}
      <RemoveButton id={row.id} {commands} />
    </div>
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

  .title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
  }

  .name {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    /* A name may be one long word. */
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  progress {
    width: 100%;
    accent-color: var(--accent);
  }
</style>
