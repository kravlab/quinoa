<!--
@component A button of the control panel with a text and the menu of choices that
it opens: the Speed menu and the Audio menu (PLAY-25). It places the menu, whose
containing block is the area of the panel, the nearest positioned ancestor.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { heightAbovePanel } from "../menu-height.ts";
  import ListButton from "./ListButton.svelte";

  let {
    text,
    buttonLabel,
    label,
    abovePanel = false,
    coveredTop = 0,
    open = $bindable(false),
    children,
  }: {
    /** What the button says. */
    text: string;
    /** The name of the button, where what it says does not name it. */
    buttonLabel?: string;
    /** The name of the menu. */
    label: string;
    /**
     * Whether the menu stands above the whole panel and not right above its
     * button: for a panel of several rows.
     */
    abovePanel?: boolean;
    /** The height of the stack of Notices, which a menu above the panel leaves free. */
    coveredTop?: number;
    /** Whether the menu is open. An owner that binds it can close the menu. */
    open?: boolean;
    /** The RadioItems of the menu; the one chosen calls `close`. */
    children: Snippet<[close: () => void]>;
  } = $props();
</script>

<!-- The menu closes once the focus has left it and its button, as it does with a
     click outside. -->
<div
  class={["panel-menu", { "above-panel": abovePanel }]}
  style:--height-above-panel={heightAbovePanel(coveredTop)}
>
  <ListButton
    {open}
    {text}
    {buttonLabel}
    {label}
    onopenchange={(next) => (open = next)}
    onfocusleave={() => (open = false)}
    {children}
  />
</div>

<style>
  /* Not positioned: the menu is placed by the panel area. The scope lets every
     menu of the panel find its own button under the same name. */
  .panel-menu {
    flex: none;
    anchor-name: --menu-button;
    anchor-scope: --menu-button;
  }

  /* Lies over the video, above its button, and takes no room in the panel. */
  .panel-menu :global([role="menu"]) {
    position: absolute;
    position-anchor: --menu-button;
    /* As high as a window with one row of buttons leaves it, and with more rows
       never beyond the top of the window: 100% is the height of the panel area,
       which ends where the window does. */
    top: max(100% - 100dvh + 0.5rem, anchor(top) - 100dvh + 4.5rem);
    /* Centred on its button, but shifted to stay between these edges. */
    right: 0.25rem;
    bottom: calc(anchor(top) + 0.5rem);
    left: 0.25rem;
    z-index: 1;
    align-self: end;
    justify-self: anchor-center;
    min-width: anchor-size(width);
    /* A low window scrolls the list instead of cutting it off. */
    max-height: stretch;
    background: var(--panel);
  }

  .above-panel :global([role="menu"]) {
    top: auto;
    right: 0.5rem;
    bottom: 100%;
    left: 0.5rem;
    max-height: var(--height-above-panel);
  }
</style>
