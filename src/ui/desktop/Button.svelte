<!--
@component A button of the desktop UI. `primary` marks the one thing to do on the
screen; `label` names a button that holds only an icon.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    label,
    primary = false,
    onclick,
    children,
  }: {
    label?: string;
    primary?: boolean;
    onclick: () => void;
    children: Snippet;
  } = $props();
</script>

<button
  type="button"
  class={{ primary, icon: label !== undefined }}
  aria-label={label}
  title={label}
  {onclick}
>
  {@render children()}
</button>

<style>
  button {
    flex: none;
    padding: 0.4375rem 0.875rem;
    border: 1px solid var(--line);
    border-radius: 0.375rem;
    background: var(--raised);
    color: var(--text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  button:hover {
    background: var(--line);
  }

  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .icon {
    padding: 0.375rem;
    border-color: transparent;
    background: var(--panel);
  }

  .primary {
    padding: 0.625rem 1.5rem;
    border-color: var(--accent);
    background: var(--accent);
    color: var(--screen);
  }

  .primary:hover {
    background: var(--text);
  }
</style>
