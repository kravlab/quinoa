<!--
@component A button. `primary` marks the one thing to do on the
screen; `label` names a button whose content does not: an icon, or a bare value.
Other attributes and attachments go to the button. The UI around it may give
`--control-size`, the least width and height of whatever is pressed (UI-11), and
`--text-button-padding`, the room on either side of the text of a button that is
neither named by `label` nor `primary`.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type {
    HTMLButtonAttributes,
    MouseEventHandler,
  } from "svelte/elements";

  let {
    label,
    primary = false,
    onclick,
    children,
    ...rest
  }: Omit<HTMLButtonAttributes, "onclick"> & {
    label?: string;
    primary?: boolean;
    onclick: MouseEventHandler<HTMLButtonElement>;
    children: Snippet;
  } = $props();
</script>

<button
  type="button"
  class={{ primary, bare: label !== undefined }}
  aria-label={label}
  title={label}
  {onclick}
  {...rest}
>
  {@render children()}
</button>

<style>
  button {
    flex: none;
    min-width: var(--control-size, auto);
    min-height: var(--control-size, auto);
    padding: 0.4375rem var(--text-button-padding, 0.875rem);
    border: 1px solid var(--line);
    border-radius: 0.375rem;
    background: var(--raised);
    color: var(--text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  /* An icon alone, in a button wider than itself. */
  .bare > :global(svg) {
    margin-inline: auto;
  }

  /* Not for touch, where the last button tapped would keep this look. */
  @media (hover: hover) {
    button:hover {
      background: var(--line);
    }
  }

  .bare {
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

  @media (hover: hover) {
    .primary:hover {
      background: var(--text);
    }
  }

  /* A toggle that is on, marked for sight. */
  button[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--screen);
  }

  /* One that can do no more. It is not `disabled`, so it keeps the focus. */
  button[aria-disabled="true"] {
    background: var(--panel);
    color: var(--muted);
    cursor: default;
  }
</style>
