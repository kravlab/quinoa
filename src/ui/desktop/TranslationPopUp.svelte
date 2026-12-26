<!--
@component The Translation pop-up of the desktop UI: a panel at the clicked Word,
beside its Cue (POP-16).
-->
<script lang="ts">
  import { tick } from "svelte";

  import { DICTIONARIES_UNAVAILABLE } from "../../core/codes.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import { isStored } from "../../core/dictionaries/dictionary-list.ts";
  import type { PopUp } from "../../core/translation/pop-up.ts";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";
  import Button from "./Button.svelte";
  import CloseButton from "./CloseButton.svelte";
  import { handFocusOn } from "./focus.ts";
  import InlineReport from "./InlineReport.svelte";
  import TranslationTabs from "./TranslationTabs.svelte";

  let {
    popUp,
    dictionaries,
    commands,
  }: {
    popUp: PopUp;
    dictionaries: DictionariesView;
    commands: Commands;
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
    commands.run(BUTTONS.closePopUp);
  }
</script>

<svelte:window {onpointerdowncapture} {onclickcapture} {onclick} />

<!-- Towards the centre of the video, from either edge. -->
<div class={["place", popUp.word.track === 1 ? "above" : "below"]}>
  <!-- It can take the focus of a part that has gone. -->
  <div
    class="panel"
    role="dialog"
    aria-labelledby={id}
    tabindex="-1"
    bind:this={panel}
  >
    <header>
      <!-- As written in the Cue (POP-11). -->
      <h2 {id}>{popUp.word.word.text}</h2>
      <CloseButton
        label={t("pop-up.close")}
        onclick={() => commands.run(BUTTONS.closePopUp)}
      />
    </header>
    {#if hasTabs}
      <!-- Every click on a Word makes new Tabs, also for the same Word. -->
      {#key tabs}
        <TranslationTabs
          word={popUp.word.word.text}
          tabs={$tabs}
          openTab={$openTab}
          {commands}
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
        <Button onclick={() => commands.run(BUTTONS.dictionarySettings)}>
          {t(
            hasStored
              ? "pop-up.dictionary-settings"
              : "pop-up.connect-dictionary",
          )}
        </Button>
      </div>
    {/if}
  </div>
</div>

<style>
  /* The room of the panel, between the area's edge and the Cue. The subtitle
     layer names the anchors; it stands before this component in the document,
     and both have the video area as their containing block, without which the
     browser would not find them. */
  .place {
    position: absolute;
    position-anchor: --clicked-word;
    /* Over the messages and the control panel with its menus, which stand after
       the video area in the document. */
    z-index: 2;
    /* Centred on the Word, but shifted to stay between these edges. */
    right: 0.5rem;
    left: 0.5rem;
    display: flex;
    flex-direction: column;
    justify-self: anchor-center;
    /* Percentages here are of the video area (POP-22). */
    width: min(400px, 90%);
    /* Only the panel in it takes the pointer from what lies behind. */
    pointer-events: none;
  }

  /* From the Cue half the area's height away, or to its edge if that is nearer
     (POP-22). */
  .above {
    top: max(0px, anchor(--clicked-cue top) - 50%);
    bottom: anchor(--clicked-cue top);
    justify-content: flex-end;
  }

  .below {
    top: anchor(--clicked-cue bottom);
    bottom: max(0px, anchor(--clicked-cue bottom) - 50%);
  }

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
    /* In line with the button beside it. */
    padding: 0.4375rem 0;
    font-size: 1.125rem;
    line-height: 1.5rem;
    overflow-wrap: anywhere;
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
</style>
