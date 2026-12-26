<!--
@component The button of one Tab in the list of the Translation pop-up. It
is dimmed while its lookup has ended without a result (POP-10, POP-13).
-->
<script lang="ts">
  import type { PopUpTab } from "../../../core/translation/pop-up-tabs.ts";
  import type { PanelLayout } from "./layout.ts";

  let {
    tab,
    id,
    panelId,
    selected,
    layout,
    onclick,
  }: {
    tab: PopUpTab;
    id: string;
    /** The id of what shows the lookup of the open Tab. */
    panelId: string;
    /** Whether it is the open one, which alone the Tab key reaches. */
    selected: boolean;
    layout: PanelLayout;
    /** Chooses it. */
    onclick: () => void;
  } = $props();
  const lookup = $derived(tab.lookup);
  const dimmed = $derived(
    $lookup.kind === "not-found" || $lookup.kind === "failed",
  );
</script>

<button
  type="button"
  role="tab"
  {id}
  class={{ dimmed, sheet: layout === "sheet" }}
  aria-selected={selected}
  aria-controls={selected ? panelId : undefined}
  tabindex={selected ? 0 : -1}
  {onclick}
>
  {tab.name}
</button>

<style>
  button {
    min-width: var(--control-size, auto);
    max-width: 100%;
    min-height: var(--control-size, auto);
    padding: 0.1875rem 0.625rem;
    border: 1px solid var(--line);
    border-radius: 0.375rem;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    /* The name of a dictionary may be one long word. */
    overflow-wrap: anywhere;
    text-align: start;
    cursor: pointer;
  }

  /* The border tells it without the colour, and moves nothing. */
  .dimmed {
    border-style: dashed;
    color: var(--muted);
  }

  @media (hover: hover) {
    button:hover {
      background: var(--line);
    }

    /* The muted colour is hard to read on that ground. */
    .dimmed:hover:not([aria-selected="true"]) {
      color: var(--text);
    }
  }

  /* The choice, marked for sight. */
  button[aria-selected="true"] {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--screen);
  }

  .dimmed[aria-selected="true"] {
    background: var(--muted);
  }

  /* In the one row of the sheet. */
  .sheet {
    flex: none;
    /* A part of the next Tab shows that the row scrolls. */
    max-width: 80%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* The open Tab is in sight until a finger scrolls the row (POP-10). */
  .sheet[aria-selected="true"] {
    scroll-initial-target: nearest;
  }
</style>
