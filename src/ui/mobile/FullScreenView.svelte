<!--
@component A view over the whole screen with Back: the dictionary settings, Settings
or About (UI-9). It stands in the grid of the screen.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Commands } from "../../core/commands.ts";
  import Button from "../shared/controls/Button.svelte";
  import Icon from "../shared/controls/Icon.svelte";
  import { t } from "../shared/messages.ts";
  import { BUTTONS } from "./bindings.ts";
  import type { closeOnSystemBack } from "./system-back.ts";

  let {
    title,
    commands,
    coveredTop,
    closeOnBack,
    children,
  }: {
    title: string;
    commands: Commands;
    /** The height of the stack of Notices, which lies over the top of the view. */
    coveredTop: number;
    /** Watches for the Back that closes the view, which counts as input. */
    closeOnBack: typeof closeOnSystemBack;
    /** What stands below the title: one element `.content`, which scrolls. */
    children: Snippet;
  } = $props();
  const id = $props.id();

  /** Closes the view, whatever is behind it. */
  const close = () => commands.run(BUTTONS.closePanel);

  // One watcher for as long as it is open, however it closes (UI-12).
  $effect(() => closeOnBack(close));
</script>

<section aria-labelledby={id} style:--covered-top="{coveredTop}px">
  <header>
    <Button label={t("full-screen-view.back")} onclick={close}>
      <Icon name="left" />
    </Button>
    <!-- Takes the focus as the view opens, which the button that was pressed for it
         has lost, and which an open menu of the panel closes without. Not Back: the
         repeats of a held Enter would press that. -->
    <h2 {id} tabindex="-1" {@attach (element) => element.focus()}>{title}</h2>
  </header>
  {@render children()}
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
    padding-top: min(var(--covered-top), 100dvh - var(--least-view));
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
