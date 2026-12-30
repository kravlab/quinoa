<!--
@component The button of each action of a report (ERR-4) whose command is
available. The buttons go straight into the box of the owner.
-->
<script lang="ts">
  import { actionsOf, type ActionCall } from "../../../core/code-actions.ts";
  import type { Report } from "../../../core/codes.ts";
  import type { Commands } from "../../../core/commands.ts";
  import Button from "../controls/Button.svelte";
  import WhileAvailable from "../controls/WhileAvailable.svelte";
  import { t } from "../messages.ts";

  let {
    report,
    primaryFirst = false,
    commands,
    onaction,
  }: {
    report: Report;
    /** Whether the first action of the report is the one thing to do. */
    primaryFirst?: boolean;
    /** Says which of the actions can do anything now. */
    commands: Commands;
    onaction: (call: ActionCall) => void;
  } = $props();
</script>

{#each actionsOf(report) as call, at (call.id)}
  <WhileAvailable {commands} id={call.id}>
    <Button primary={primaryFirst && at === 0} onclick={() => onaction(call)}>
      {t(`command.${call.id}`)}
    </Button>
  </WhileAvailable>
{/each}
