<!--
@component The button that closes what it stands on: a cross, which `label` names,
since it does not say what is closed.
-->
<script lang="ts">
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let { label, onclick }: { label: string; onclick: () => void } = $props();
</script>

<Button {label} {onclick}>
  <Icon name="close" />
</Button>
