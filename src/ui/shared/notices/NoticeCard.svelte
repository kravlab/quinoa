<!--
@component One Notice of the stack (ERR-6, ERR-16): how it looks, its time and its
actions. The Notice of each UI is this one with what its input needs: other
attributes and attachments go to the element.
-->
<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";

  import type { ActionCall } from "../../../core/code-actions.ts";
  import { CODES } from "../../../core/codes.ts";
  import type { Commands } from "../../../core/commands.ts";
  import type { Notice } from "../../../core/notices.ts";
  import CloseButton from "../controls/CloseButton.svelte";
  import { t } from "../messages.ts";
  import ReportContent from "../reports/ReportContent.svelte";
  import { runNoticeTime } from "./notice-time.ts";

  let {
    notice,
    commands,
    onclose,
    held,
    actionsInRow = false,
    installAvailable,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & {
    notice: Notice;
    commands: Commands;
    onclose: () => void;
    /** Whether an input on the Notice stops its time. */
    held: boolean;
    /** As `ReportContent` has it. */
    actionsInRow?: boolean;
    /** The same. */
    installAvailable: boolean;
  } = $props();
  const isError = $derived(CODES[notice.code].level === "error");

  // The time runs while the Notice is on the screen and nothing holds it (ERR-6).
  $effect(() => {
    if (!held) return runNoticeTime(notice, () => onclose());
  });

  /** Runs one of the actions, which also closes the Notice (ERR-6). */
  function act(call: ActionCall) {
    commands.run(call);
    onclose();
  }
</script>

<div class="notice" role={isError ? "alert" : "status"} {...rest}>
  <ReportContent
    report={notice}
    {actionsInRow}
    {installAvailable}
    onaction={act}
  />
  <CloseButton label={t("notice.close")} onclick={onclose} />
</div>

<style>
  .notice {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.5rem 0.5rem 0.5rem 0.875rem;
    /* Sets it off from a dark picture. */
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    pointer-events: auto;
  }
</style>
