<!--
@component An error or a warning shown at the object it is about, for as long as
the object is in that state (ERR-4).
-->
<script lang="ts">
  import { CODES, type Report } from "../../../core/codes.ts";
  import type { Commands } from "../../../core/commands.ts";
  import ReportContent from "./ReportContent.svelte";

  let {
    report,
    text,
    installAvailable,
    commands,
  }: {
    report: Report;
    /** Instead of the sentence of the report. */
    text?: string;
    /** As `ReportContent` has it. */
    installAvailable?: boolean;
    commands: Commands;
  } = $props();
</script>

<!-- An alert only if no Notice tells it. -->
<div role={CODES[report.code].notice === "never" ? "alert" : undefined}>
  <ReportContent
    {report}
    {text}
    {installAvailable}
    onaction={(call) => commands.run(call)}
  />
</div>

<style>
  div {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
  }
</style>
