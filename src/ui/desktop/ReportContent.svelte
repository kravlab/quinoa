<!--
@component What a Notice and an inline error or warning show about a report: the
sign of its level, its sentence and a button for each of its actions (ERR-4).
The parts stand side by side in the flex box of the owner.
-->
<script lang="ts">
  import { actionsOf, type ActionCall } from "../../core/code-actions.ts";
  import { CODES, type Report } from "../../core/codes.ts";
  import { t } from "../shared/messages.ts";
  import { reportText } from "../shared/report-text.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let {
    report,
    text,
    onaction,
  }: {
    report: Report;
    /** Instead of the sentence, where what it names stands beside it. */
    text?: string;
    onaction: (call: ActionCall) => void;
  } = $props();
  const isError = $derived(CODES[report.code].level === "error");
</script>

<span class={["sign", { error: isError }]}>
  <Icon name={isError ? "error" : "warning"} />
</span>
<div class="content">
  <span>{text ?? reportText(report)}</span>
  {#each actionsOf(report) as call (call.id)}
    <Button onclick={() => onaction(call)}>{t(`command.${call.id}`)}</Button>
  {/each}
</div>

<style>
  .sign {
    padding-top: 0.4375rem;
    color: var(--accent);
  }

  .error {
    color: var(--error);
  }

  .content {
    display: grid;
    flex: 1;
    justify-items: start;
    gap: 0.625rem;
    padding: 0.5rem 0;
    /* A file name may be one long word. */
    overflow-wrap: anywhere;
  }
</style>
