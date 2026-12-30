<!-- @component One Notice of the stack (ERR-6, ERR-16). -->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { Notice } from "../../core/notices.ts";
  import NoticeCard from "../shared/notices/NoticeCard.svelte";

  let {
    notice,
    commands,
    onclose,
  }: {
    notice: Notice;
    commands: Commands;
    onclose: () => void;
  } = $props();

  let hovered = $state(false);
</script>

<!-- The time of a warning stands still while the pointer is over it (ERR-6). -->
<NoticeCard
  {notice}
  {commands}
  {onclose}
  held={hovered}
  onpointerenter={() => (hovered = true)}
  onpointerleave={() => (hovered = false)}
/>
