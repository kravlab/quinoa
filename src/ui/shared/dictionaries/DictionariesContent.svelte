<!--
@component What the dictionary settings of both UIs show: the button that adds
dictionaries, the list of them, and why there is none (UI-9). It scrolls
where the UI around it bounds its height.
-->
<script lang="ts">
  import { tick } from "svelte";

  import {
    DICTIONARIES_UNAVAILABLE,
    STORAGE_NOT_PERSISTED,
  } from "../../../core/codes.ts";
  import type { Commands } from "../../../core/commands.ts";
  import type { DictionariesView } from "../../../core/dictionaries/dictionaries.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import { handFocusOn, keepFocusIn, successorOfFocused } from "../focus.ts";
  import { t } from "../messages.ts";
  import InlineReport from "../reports/InlineReport.svelte";
  import DictionaryRow from "./DictionaryRow.svelte";

  let {
    dictionaries,
    installAvailable,
    commands,
  }: {
    dictionaries: DictionariesView;
    /** The value of `App.installAvailable`, for the warning about the storage. */
    installAvailable: boolean;
    commands: Commands;
  } = $props();
  const list = $derived(dictionaries.list);
  const unavailable = $derived(dictionaries.unavailable);
  const storageNotPersisted = $derived(dictionaries.storageNotPersisted);
  // State, as the list comes and goes with its rows.
  let rows = $state<HTMLElement | null>(null);
  /** The Add dictionaries button, which is there whatever the rows are. */
  let add: HTMLElement;

  // A row has the same buttons only for as long as it has the same state, so the
  // one with the focus may be about to go. After a removal the next row can be
  // removed in the same way; there it asks first as well.
  $effect.pre(() => {
    // Read first, so that the effect follows it also while there is no list.
    const states = new Map($list.map(({ id, state }) => [id, state]));
    for (const row of rows?.querySelectorAll("li") ?? []) {
      const { id = "", state } = row.dataset;
      if (states.get(id) === state) continue;
      handFocusOn(row, () =>
        (successorOfFocused(rows, "[data-remove]") ?? add).focus(),
      );
    }
    // A button with the focus may also move, together with its row.
    void tick().then(keepFocusIn(rows));
  });
</script>

<div class="content">
  {#if $storageNotPersisted}
    <InlineReport
      report={STORAGE_NOT_PERSISTED}
      {installAvailable}
      {commands}
    />
  {/if}
  {#if $unavailable}
    <InlineReport report={DICTIONARIES_UNAVAILABLE} {commands} />
  {:else}
    <Button
      onclick={() => commands.run(SHARED_BUTTONS.addDictionaries)}
      {@attach (element: HTMLElement) => {
        add = element;
      }}
    >
      {t("dictionaries.add")}
    </Button>
    {#if $list.length > 0}
      <ul bind:this={rows}>
        {#each $list as row (row.id)}
          <li data-id={row.id} data-state={row.state}>
            <DictionaryRow {row} rows={$list} {commands} />
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .content {
    display: grid;
    /* A long name breaks instead of widening the panel. */
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
    gap: 0.75rem;
    min-height: 0;
    padding: 0.75rem;
    overflow-y: auto;
  }

  ul {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 0.5rem 0.625rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
  }
</style>
