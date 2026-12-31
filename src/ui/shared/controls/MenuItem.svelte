<!-- @component One item of a MenuList. Other attributes go to the button. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  let {
    onclick,
    children,
    ...rest
  }: Omit<HTMLButtonAttributes, "onclick"> & {
    onclick: () => void;
    children: Snippet;
  } = $props();
</script>

<button type="button" role="menuitem" tabindex="-1" {onclick} {...rest}>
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

  /* One that cannot be chosen. It is not `disabled`, so the keys still reach it. */
  button[aria-disabled="true"] {
    background: var(--panel);
    color: var(--muted);
    cursor: default;
  }
</style>
