<!--
@component The dictionary settings of the desktop UI: a panel over the video, at
its left edge (UI-9).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import CloseButton from "../shared/controls/CloseButton.svelte";
  import DictionariesContent from "../shared/dictionaries/DictionariesContent.svelte";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";

  let {
    dictionaries,
    commands,
  }: { dictionaries: DictionariesView; commands: Commands } = $props();
  const id = $props.id();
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
  <DictionariesContent {dictionaries} {commands} />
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
</style>
