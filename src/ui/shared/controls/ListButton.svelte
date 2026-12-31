<!--
@component A button and the list of items that it opens: the Speed menu, the Audio
menu, the lists of the Subtitles menu and the app menu (PLAY-25, PLAY-27, UI-9). The
owner keeps whether the list is open, and places the button and the list: they have
no box of their own here.
-->
<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import { handFocusOn } from "../focus.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";
  import { takeListKey } from "./menu-list.ts";
  import MenuList from "./MenuList.svelte";

  let {
    open,
    text,
    icon,
    buttonLabel,
    label,
    leavesEscape = false,
    onopenchange,
    onfocusleave,
    children,
  }: {
    open: boolean;
    /** What the button says. */
    text?: string;
    /** What the button shows instead of a text; `buttonLabel` names it then. */
    icon?: ComponentProps<typeof Icon>["name"];
    /** The name of the button, where what it says does not name it. */
    buttonLabel?: string;
    /** The name of the list. */
    label: string;
    /** Whether Esc is left to the window: core closes the list for it then. */
    leavesEscape?: boolean;
    /** Asks the owner to open or to close the list. */
    onopenchange: (open: boolean) => void;
    /**
     * Tells that the focus has left the button and the list, from `target`. The
     * owner decides whether that closes the list.
     */
    onfocusleave: (target: EventTarget | null) => void;
    /** The RadioItems or MenuItems of the list; the one chosen calls `close`. */
    children: Snippet<[close: () => void]>;
  } = $props();
  /** What holds the button and its list. */
  let root: HTMLElement;
  /** The button, which gets the focus back from the list. */
  let button: HTMLElement;

  /** Puts the focus on the button. */
  function focusButton() {
    button.focus();
  }

  /** Closes the list, with the focus where it came from. */
  function close() {
    focusButton();
    onopenchange(false);
  }

  // A list that the owner closes from outside may have the focus with it.
  $effect.pre(() => {
    if (!open) handFocusOn(root, focusButton);
  });

  /** Hands the keys of the open list to it (PLAY-25, PLAY-27). */
  function onkeydown(event: KeyboardEvent) {
    if (open) takeListKey(event, root, leavesEscape ? undefined : close);
  }

  /**
   * Tells the owner once the focus has left both the list and its button. A
   * press on the button leaves the list to its click: closing here as well would
   * make that click open it again.
   */
  function onfocusout({ target, relatedTarget }: FocusEvent) {
    if (relatedTarget instanceof Node && root.contains(relatedTarget)) return;
    onfocusleave(target);
  }
</script>

<!-- Only catches what happens on the button and the list inside it. -->
<div
  class="list-button"
  role="presentation"
  bind:this={root}
  {onkeydown}
  {onfocusout}
>
  <Button
    label={buttonLabel}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => onopenchange(!open)}
    {@attach (element: HTMLElement) => {
      button = element;
    }}
  >
    {#if icon}<Icon name={icon} />{:else}{text}{/if}
  </Button>
  {#if open}
    <MenuList {label}>
      {@render children(close)}
    </MenuList>
  {/if}
</div>

<style>
  /* The owner's box lays out the button and the list. */
  .list-button {
    display: contents;
  }
</style>
