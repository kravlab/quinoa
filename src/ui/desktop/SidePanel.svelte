<!--
@component A panel over the video, at its left edge: the dictionary settings,
Settings or About (UI-9). It stands in the grid of the window.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Commands } from "../../core/commands.ts";
  import CloseButton from "../shared/controls/CloseButton.svelte";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";

  let {
    title,
    commands,
    children,
  }: {
    title: string;
    commands: Commands;
    /** What stands below the title; it scrolls by itself. */
    children: Snippet;
  } = $props();
  const id = $props.id();
</script>

<!-- A region, not a dialog: the player stays in use beside it. -->
<section aria-labelledby={id}>
  <header>
    <h2 {id}>{title}</h2>
    <CloseButton
      label={t("side-panel.close")}
      onclick={() => commands.run(BUTTONS.closePanel)}
    />
  </header>
  {@render children()}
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
