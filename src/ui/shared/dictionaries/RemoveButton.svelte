<!--
@component The button that removes an imported dictionary. It asks in its own place:
the first click turns it into its confirmation (DICT-32, ERR-3).
-->
<script lang="ts">
  import type { MouseEventHandler } from "svelte/elements";

  import type { Commands } from "../../../core/commands.ts";
  import { removeCommand } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import { t } from "../messages.ts";

  let {
    id,
    commands,
  }: {
    /** The id of the dictionary. */
    id: string;
    commands: Commands;
  } = $props();
  /** Whether the next click removes the dictionary. */
  let confirming = $state(false);
  /** What the button says. It is its name too, or that would hold `::after`. */
  const text = $derived(
    t(confirming ? "dictionaries.confirm-remove" : "dictionaries.remove"),
  );

  /** Asks first, and removes the dictionary at the click that confirms it. */
  const onclick: MouseEventHandler<HTMLButtonElement> = ({
    currentTarget,
    detail,
  }) => {
    if (!confirming) {
      confirming = true;
      // Not every browser focuses a button that is clicked (Safari does not), and
      // one without the focus could never lose it.
      currentTarget.focus();
      return;
    }
    // The second click of a double click was meant for "Remove". A click of the
    // keyboard has a `detail` of 0.
    if (detail <= 1) commands.run(removeCommand(id));
  };

  /** Keeps a held Enter, which clicks again and again, from confirming. */
  function onkeydown(event: KeyboardEvent) {
    if (event.repeat && event.key === "Enter") event.preventDefault();
  }

  /**
   * Keeps the focus on the confirmation when it is pressed itself. A browser that
   * focuses no pressed button (Safari) could take it away, and the click would ask
   * again.
   */
  function onmousedown(event: MouseEvent) {
    if (confirming) event.preventDefault();
  }
</script>

<!-- `data-remove` is how the list finds the same button of another row, for the focus
     once this one goes. -->
<Button
  data-remove
  aria-label={text}
  {onclick}
  {onkeydown}
  {onmousedown}
  onblur={() => (confirming = false)}
>
  <span data-longest={t("dictionaries.confirm-remove")}>{text}</span>
</Button>

<style>
  span {
    display: grid;
    justify-items: center;
  }

  /* As wide with either text, so that the confirmation does not grow into another
     place, away from the pointer. Hidden from assistive technology as well. */
  span::after {
    content: attr(data-longest);
    height: 0;
    visibility: hidden;
  }
</style>
