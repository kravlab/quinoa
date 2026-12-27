<!-- @component The dictionary settings of the desktop UI (UI-9). -->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import DictionariesContent from "../shared/dictionaries/DictionariesContent.svelte";
  import { t } from "../shared/messages.ts";
  import SidePanel from "./SidePanel.svelte";

  let {
    dictionaries,
    installAvailable,
    commands,
  }: {
    dictionaries: DictionariesView;
    /** The value of `App.installAvailable` (BUILD-19). */
    installAvailable: boolean;
    commands: Commands;
  } = $props();
</script>

<SidePanel title={t("dictionaries.title")} {commands}>
  <DictionariesContent {dictionaries} {installAvailable} {commands} />
</SidePanel>
