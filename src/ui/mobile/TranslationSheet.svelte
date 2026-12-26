<!--
@component The Translation pop-up of the mobile UI: a bottom sheet, no taller than
half the screen (POP-18). It stands in the grid of the screen.
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import type { PopUp } from "../../core/translation/pop-up.ts";
  import TranslationPanel from "../shared/translation/TranslationPanel.svelte";
  import { BUTTONS } from "./bindings.ts";
  import { swipeDownAway } from "./swipe.ts";
  import { closeOnSystemBack } from "./system-back.ts";

  let {
    popUp,
    dictionaries,
    commands,
    size = $bindable(),
  }: {
    popUp: PopUp;
    dictionaries: DictionariesView;
    commands: Commands;
    /** The size of the sheet, once it is measured. */
    size?: ResizeObserverSize[] | undefined;
  } = $props();

  /** Closes the pop-up, whichever Word it is open for by then. */
  const close = () => commands.run(BUTTONS.closePopUp);

  // Once for the sheet, not for each Word that is put into it (UI-12).
  $effect(() => closeOnSystemBack(close));
</script>

<div class="sheet" bind:borderBoxSize={size} {@attach swipeDownAway(close)}>
  <TranslationPanel {popUp} {dictionaries} {commands} />
</div>

<style>
  .sheet {
    position: relative;
    /* Over the menus of the control panel too (POP-25). */
    z-index: 2;
    grid-area: 1 / 1 / -1 / -1;
    align-self: end;
    display: flex;
    flex-direction: column;
    /* Of the screen, which the grid fills (POP-18). */
    max-height: 50%;
  }

  /* The parts of the shared panel, which looks different here. */
  .sheet :global {
    [role="dialog"] {
      position: relative;
      /* Room for the handle. */
      padding-top: 0.5rem;
      border-width: 1px 0 0;
      border-radius: 1rem 1rem 0 0;
    }

    /* The handle, which only shows that the sheet can be swiped. */
    [role="dialog"]::before {
      content: "";
      position: absolute;
      top: 0.375rem;
      left: 50%;
      width: 2.25rem;
      height: 0.25rem;
      border-radius: 0.125rem;
      background: var(--muted);
      transform: translateX(-50%);
    }

    [role="tablist"] {
      /* One row, or tabs of the size of a finger would leave the article no room. */
      flex-wrap: nowrap;
      overflow: auto hidden;
      overscroll-behavior: contain;
      /* As the padding, or the open Tab in sight would scroll the first one. */
      scroll-padding-inline: 0.75rem;
      scrollbar-width: none;
    }

    [role="tab"] {
      flex: none;
      /* A part of the next Tab shows that the row scrolls. */
      max-width: 80%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* The open Tab is in sight until a finger scrolls the row (POP-10). */
    [role="tab"][aria-selected="true"] {
      scroll-initial-target: nearest;
    }
  }

  /* On a phone on its side the Word, the Tabs and the close button share a row. */
  @media (max-height: 30rem) {
    .sheet :global([role="dialog"]:has([role="tablist"])) {
      display: grid;
      grid-template-rows: auto minmax(3rem, 1fr);
      grid-template-columns: fit-content(35%) minmax(0, 1fr) auto;
      column-gap: 0.5rem;
    }

    .sheet :global([role="dialog"]:has([role="tablist"])) :global {
      header {
        display: contents;
      }

      h2 {
        grid-area: 1 / 1;
        margin: 0.25rem 0 0.25rem 0.75rem;
      }

      [role="tablist"] {
        grid-area: 1 / 2;
        border-bottom: none;
      }

      header > button {
        grid-area: 1 / 3;
        align-self: start;
        margin: 0.25rem 0.375rem 0 0;
      }

      [role="tabpanel"] {
        grid-area: 2 / 1 / auto / -1;
        border-top: 1px solid var(--line);
      }
    }
  }
</style>
