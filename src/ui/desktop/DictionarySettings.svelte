<!--
@component The dictionary settings of the desktop UI: a panel over the video, at
its left edge (UI-9).
-->
<script lang="ts">
  import { tick } from "svelte";

  import {
    DICTIONARIES_UNAVAILABLE,
    STORAGE_NOT_PERSISTED,
  } from "../../core/codes.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";
  import Button from "./Button.svelte";
  import CloseButton from "./CloseButton.svelte";
  import DictionaryRow from "./DictionaryRow.svelte";
  import { handFocusOn, keepFocusIn, successorOfFocused } from "./focus.ts";
  import InlineReport from "./InlineReport.svelte";

  let {
    dictionaries,
    commands,
  }: { dictionaries: DictionariesView; commands: Commands } = $props();
  const id = $props.id();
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

<!-- A region, not a dialog: the player stays in use beside it. -->
<section aria-labelledby={id}>
  <header>
    <h2 {id}>{t("dictionaries.title")}</h2>
    <CloseButton
      label={t("dictionaries.close")}
      onclick={() => commands.run(BUTTONS.closePanel)}
    />
  </header>
  <div class="content">
    {#if $storageNotPersisted}
      <InlineReport report={STORAGE_NOT_PERSISTED} {commands} />
    {/if}
    {#if $unavailable}
      <InlineReport report={DICTIONARIES_UNAVAILABLE} {commands} />
    {:else}
      <Button
        onclick={() => commands.run(BUTTONS.addDictionaries)}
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
</section>

<style>
  /* In the first row of the window, which ends where the control panel begins.
     Positioned, or the video area would be painted over it; what the app has to
     say stands after it in the document, and so lies over it. */
  section {
    position: relative;
    grid-area: 1 / 1;
    display: flex;
    flex-direction: column;
    justify-self: start;
    box-sizing: border-box;
    width: min(22rem, 90%);
    min-height: 0;
    /* For a room too low even for the title: the rest scrolls by itself. */
    overflow-y: auto;
    border-right: 1px solid var(--line);
    background: var(--panel);
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.375rem 0.375rem 0.375rem 0.75rem;
    border-bottom: 1px solid var(--line);
  }

  h2 {
    margin: 0;
    font-size: 1.125rem;
    line-height: 1.5rem;
  }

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
