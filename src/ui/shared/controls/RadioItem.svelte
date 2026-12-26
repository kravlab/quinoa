<!-- @component One item of a RadioList. Other attributes go to the button. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  let {
    checked,
    onclick,
    children,
    ...rest
  }: Pick<HTMLButtonAttributes, "aria-current"> & {
    checked: boolean;
    onclick: () => void;
    children: Snippet;
  } = $props();
</script>

<button
  type="button"
  role="menuitemradio"
  tabindex="-1"
  aria-checked={checked}
  {onclick}
  {...rest}
>
  {@render children()}
</button>

<style>
  button {
    min-width: var(--control-size, auto);
    min-height: var(--control-size, auto);
    padding: 0.25rem 0.75rem;
    border: 0;
    border-radius: 0.25rem;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    text-align: inherit;
    cursor: pointer;
  }

  @media (hover: hover) {
    button:hover {
      background: var(--line);
    }
  }

  /* The choice, marked for sight. */
  button[aria-checked="true"] {
    background: var(--accent);
    color: var(--screen);
    font-weight: 600;
  }
</style>
