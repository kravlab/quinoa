<!--
@component The panel of the Translation pop-up of both UIs: the clicked Word and
what is known about it, or why there is nothing (POP-11, POP-21). It closes the
pop-up for a click outside it (POP-17). The UI around it places it and bounds its
height; the articles scroll inside. A click on that place counts as outside.
-->
<script lang="ts">
  import { tick } from "svelte";

  import { DICTIONARIES_UNAVAILABLE } from "../../../core/codes.ts";
  import type { Commands } from "../../../core/commands.ts";
  import type { DictionariesView } from "../../../core/dictionaries/dictionaries.ts";
  import { isStored } from "../../../core/dictionaries/dictionary-list.ts";
  import type { PopUp } from "../../../core/translation/pop-up.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import CloseButton from "../controls/CloseButton.svelte";
  import { handFocusOn } from "../focus.ts";
  import { t } from "../messages.ts";
  import InlineReport from "../reports/InlineReport.svelte";
  import type { PanelLayout } from "./layout.ts";
  import TranslationTabs from "./TranslationTabs.svelte";

  let {
    popUp,
    dictionaries,
    commands,
    layout = "floating",
  }: {
    popUp: PopUp;
    dictionaries: DictionariesView;
    commands: Commands;
    layout?: PanelLayout;
  } = $props();
  const id = $props.id();
  const list = $derived(dictionaries.list);
  const unavailable = $derived(dictionaries.unavailable);
  const storedKnown = $derived(dictionaries.storedKnown);
  // Whether any is stored: without Tabs, none of those is enabled, or can be read
  // (POP-21).
  const hasStored = $derived($list.some(isStored));
  const tabs = $derived(popUp.tabs);
  const openTab = $derived(popUp.openTab);
  const hasTabs = $derived($tabs.length > 0);
  /** What a click is inside or outside of. */
  let panel: HTMLElement | undefined;
  /** The pop-up that was open when the click began to be handled. */
  let openAtClick: PopUp | undefined;
  /** Whether the pointer was last pressed inside the panel. */
  let pressedInside = false;

  /** Moves the focus to the panel if it was lost with what has just gone. */
  async function keepFocus(): Promise<void> {
    await tick();
    // There is none any more when the pop-up has closed meanwhile.
    if (!panel?.contains(document.activeElement)) panel?.focus();
  }

  // The Tabs and the message without them take each other's place, maybe with the
  // focus in what goes.
  $effect.pre(() => {
    // Read, so that the effect follows it.
    void hasTabs;
    handFocusOn(panel, () => void keepFocus());
  });

  /** Whether an event happened inside the panel. */
  const isInside = (event: Event) =>
    panel !== undefined && event.composedPath().includes(panel);

  /** Notes where the pointer is pressed. */
  function onpointerdowncapture(event: PointerEvent) {
    pressedInside = isInside(event);
  }

  /** Notes the open pop-up before anything on the page handles the click. */
  function onclickcapture() {
    openAtClick = popUp;
  }

  /**
   * Closes the pop-up for a click outside it (POP-17). The window gets the click
   * last, so the command of what was clicked has run: a pop-up which that opened
   * or put another Word into is not the one the click was outside of.
   */
  function onclick(event: MouseEvent) {
    if (openAtClick !== popUp || isInside(event)) return;
    // The browser reports a drag, as for selecting text, as a click on what
    // holds both of its ends. A click of the keyboard has a `detail` of 0 and
    // nothing to do with the last press.
    if (pressedInside && event.detail > 0) return;
    commands.run(SHARED_BUTTONS.closePopUp);
  }
</script>

<svelte:window {onpointerdowncapture} {onclickcapture} {onclick} />

<!-- It can take the focus of a part that has gone. -->
<div
  class={["panel", { sheet: layout === "sheet", "with-tabs": hasTabs }]}
  role="dialog"
  aria-labelledby={id}
  tabindex="-1"
  bind:this={panel}
>
  <header>
    <!-- As written in the Cue (POP-11). -->
    <h2 {id}>{popUp.word.word.text}</h2>
    <div class="close">
      <CloseButton
        label={t("pop-up.close")}
        onclick={() => commands.run(SHARED_BUTTONS.closePopUp)}
      />
    </div>
  </header>
  {#if hasTabs}
    <!-- Every click on a Word makes new Tabs, also for the same Word. -->
    {#key tabs}
      <TranslationTabs
        word={popUp.word.word.text}
        tabs={$tabs}
        openTab={$openTab}
        {commands}
        {layout}
      />
    {/key}
  {:else if $unavailable}
    <div class="unavailable">
      <InlineReport report={DICTIONARIES_UNAVAILABLE} {commands} />
    </div>
  {:else if !$storedKnown}
    <!-- There may be dictionaries, whose Tabs come in its place then. -->
    <div class="empty">
      <p>{t("pop-up.looking-up")}</p>
    </div>
  {:else}
    <div class="empty">
      <p>
        {t(hasStored ? "pop-up.none-enabled" : "pop-up.no-dictionary")}
      </p>
      <Button onclick={() => commands.run(SHARED_BUTTONS.dictionarySettings)}>
        {t(
          hasStored
            ? "pop-up.dictionary-settings"
            : "pop-up.connect-dictionary",
        )}
      </Button>
    </div>
  {/if}
</div>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    max-height: 100%;
    /* For a room too low even for the header: the article scrolls by itself. */
    overflow-y: auto;
    /* Sets it off from a dark picture. */
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    pointer-events: auto;
  }

  header {
    display: flex;
    flex: none;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.375rem 0.375rem 0.25rem 0.75rem;
  }

  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    /* In line with the button beside it, which is 2.375rem high on its own. */
    padding: calc((var(--control-size, 2.375rem) - 1.5rem) / 2) 0;
    font-size: 1.125rem;
    line-height: 1.5rem;
    overflow-wrap: anywhere;
  }

  /* The box that places the button, which is no element of this component. */
  .close {
    display: flex;
    flex: none;
  }

  .empty {
    display: grid;
    justify-items: start;
    gap: 0.75rem;
    padding: 0.25rem 0.75rem 0.75rem;
  }

  .unavailable {
    padding: 0 0.75rem 0.25rem;
  }

  p {
    margin: 0;
  }

  .sheet {
    position: relative;
    /* Room for the handle. */
    padding-top: 0.5rem;
    border-width: 1px 0 0;
    border-radius: 1rem 1rem 0 0;
  }

  /* The handle, which only shows that the sheet can be swiped. */
  .sheet::before {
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

  /* On a phone on its side the Word, the Tabs and the close button share a row.
     TranslationTabs places its two parts in this grid, on the same screens. */
  @media (max-height: 30rem) {
    .sheet.with-tabs {
      display: grid;
      grid-template-rows: auto minmax(3rem, 1fr);
      grid-template-columns: fit-content(35%) minmax(0, 1fr) auto;
      column-gap: 0.5rem;
    }

    .sheet.with-tabs header {
      display: contents;
    }

    .sheet.with-tabs h2 {
      grid-area: 1 / 1;
      margin: 0.25rem 0 0.25rem 0.75rem;
    }

    .sheet.with-tabs .close {
      grid-area: 1 / 3;
      align-self: start;
      margin: 0.25rem 0.375rem 0 0;
    }
  }
</style>
