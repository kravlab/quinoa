<!--
@component What a Notice and an inline error or warning show about a report: the
sign of its level, its sentence and a button for each of its actions (ERR-4)
whose command is available.
The parts stand side by side in the flex box of the owner.
-->
<script lang="ts">
  import { actionsOf, type ActionCall } from "../../../core/code-actions.ts";
  import { CODES, type Report } from "../../../core/codes.ts";
  import type { Commands } from "../../../core/commands.ts";
  import Button from "../controls/Button.svelte";
  import Icon from "../controls/Icon.svelte";
  import WhileAvailable from "../controls/WhileAvailable.svelte";
  import { t } from "../messages.ts";
  import { reportText } from "../report-text.ts";

  let {
    report,
    text,
    actionsInRow = false,
    commands,
    onaction,
  }: {
    report: Report;
    /** Instead of the sentence, where what it names stands beside it. */
    text?: string;
    /**
     * Whether the actions stand side by side below the sentence, as far as there
     * is room, and not one below the other: for a low screen.
     */
    actionsInRow?: boolean;
    /** Says which of the actions can do anything now. */
    commands: Commands;
    onaction: (call: ActionCall) => void;
  } = $props();
  const isError = $derived(CODES[report.code].level === "error");
</script>

<span class={["sign", { error: isError }]}>
  <Icon name={isError ? "error" : "warning"} />
</span>
<div class={["content", { "actions-in-row": actionsInRow }]}>
  <span>{text ?? reportText(report)}</span>
  {#each actionsOf(report) as call (call.id)}
    <WhileAvailable {commands} id={call.id}>
      <Button onclick={() => onaction(call)}>{t(`command.${call.id}`)}</Button>
    </WhileAvailable>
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

  .actions-in-row {
    display: flex;
    flex-wrap: wrap;
  }

  .actions-in-row > span {
    flex-basis: 100%;
  }
</style>
