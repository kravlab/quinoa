<!--
@component What the open panel shows below its title: the dictionary settings, Settings
or About (UI-9). Each UI puts it in a frame of its own.
-->
<script lang="ts">
  import type { App, PanelId } from "../../core/app.ts";
  import DictionariesContent from "./dictionaries/DictionariesContent.svelte";
  import AboutContent from "./settings/AboutContent.svelte";
  import SettingsContent from "./settings/SettingsContent.svelte";

  let {
    panel,
    app,
  }: {
    /** The panel to show; the app menu is none of these. */
    panel: Exclude<PanelId, "menu">;
    app: Pick<
      App,
      "dictionaries" | "uiChoice" | "oldFormats" | "buildVersion" | "commands"
    >;
  } = $props();
</script>

{#if panel === "dictionaries"}
  <DictionariesContent
    dictionaries={app.dictionaries}
    commands={app.commands}
  />
{:else if panel === "settings"}
  <SettingsContent
    uiChoice={app.uiChoice}
    oldFormats={app.oldFormats}
    commands={app.commands}
  />
{:else}
  <AboutContent buildVersion={app.buildVersion} />
{/if}
