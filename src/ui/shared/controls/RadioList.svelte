<!--
@component A list of items that a button opens. The focus goes to the checked
item when it opens, or to the first one of a list with none. ListButton has the keys go to `takeListKey`; its
owner places the list, by its role.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { focusChecked } from "./radio-list.ts";

  let { label, children }: { label: string; children: Snippet } = $props();
</script>

<div role="menu" tabindex="-1" aria-label={label} {@attach focusChecked}>
  {@render children()}
</div>

<style>
  div {
    display: grid;
    gap: 0.125rem;
    box-sizing: border-box;
    /* Room for the focus ring of an item, which the scrolling would cut off. */
    padding: 0.375rem;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
  }
</style>
