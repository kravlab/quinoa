<!--
@component What About of both UIs shows: the name of the app and the build version
(UI-4). It scrolls where the UI around it bounds its height.
-->
<script lang="ts">
  import { t } from "../messages.ts";

  let { buildVersion }: { buildVersion: string } = $props();
</script>

<div class="content">
  <p class="name">{t("app.name")}</p>
  <!-- Whole and as text, to be copied into a report. -->
  <p>{t("code.build.version", { version: buildVersion })}</p>
</div>

<style>
  .content {
    display: grid;
    /* A commit hash is one long word: it breaks instead of widening the panel. */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
    min-height: 0;
    padding: 0.75rem;
    overflow-y: auto;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
  }

  .name {
    color: var(--accent);
    font-size: 1.25rem;
    font-weight: 600;
  }
</style>
