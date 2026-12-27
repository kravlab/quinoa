<!--
@component An item of a RadioList that is one of several choices. Other attributes
go to the button.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import MenuItem from "./MenuItem.svelte";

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

<MenuItem role="menuitemradio" aria-checked={checked} {onclick} {...rest}>
  {@render children()}
</MenuItem>
