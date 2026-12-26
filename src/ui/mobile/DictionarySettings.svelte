<!--
@component The dictionary settings of the mobile UI: a view over the whole screen
(UI-9). It stands in the grid of the screen.
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import Button from "../shared/controls/Button.svelte";
  import Icon from "../shared/controls/Icon.svelte";
  import DictionariesContent from "../shared/dictionaries/DictionariesContent.svelte";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";
  import type { closeOnSystemBack } from "./system-back.ts";

  let {
    dictionaries,
    commands,
    coveredTop,
    closeOnBack,
  }: {
    dictionaries: DictionariesView;
    commands: Commands;
    /** The height of the stack of Notices, which lies over the top of the view. */
    coveredTop: number;
    /** Watches for the Back that closes the settings, which counts as input. */
    closeOnBack: typeof closeOnSystemBack;
  } = $props();
  const id = $props.id();

  /** Closes the settings, whatever is behind them. */
  const close = () => commands.run(BUTTONS.closePanel);

  // One watcher for as long as they are open, however they close (UI-12).
  $effect(() => closeOnBack(close));
</script>

<section aria-labelledby={id} style:--covered-top="{coveredTop}px">
  <header>
    <Button label={t("dictionaries.back")} onclick={close}>
      <Icon name="left" />
    </Button>
    <!-- Takes the focus as they open, which the button that was pressed for it has
         lost, and which an open menu of the panel closes without. Not Back: the
         repeats of a held Enter would press that. -->
    <h2 {id} tabindex="-1" {@attach (element) => element.focus()}>
      {t("dictionaries.title")}
    </h2>
  </header>
  <DictionariesContent {dictionaries} {commands} />
</section>

<style>
  /* Over the panel, its menus and the Translation pop-up. */
  section {
    position: relative;
    z-index: 3;
    grid-area: 1 / 1 / -1 / -1;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    min-height: 0;
    /* Everything begins below the Notices, whose stack ends there too (ERR-8). */
    padding-top: min(var(--covered-top), 100dvh - var(--least-settings));
    background: var(--panel);
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.75rem 0.25rem 0.25rem;
    border-bottom: 1px solid var(--line);
  }

  h2 {
    margin: 0;
    font-size: 1.125rem;
    line-height: 1.5rem;
  }

  /* The shared content, which scrolls by itself: a finger that goes on past its
     end moves nothing behind it. */
  section > :global(.content) {
    overscroll-behavior: contain;
  }
</style>
