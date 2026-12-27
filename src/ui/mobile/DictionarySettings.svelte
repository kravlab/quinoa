<!-- @component The dictionary settings of the mobile UI (UI-9). -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import DictionariesContent from "../shared/dictionaries/DictionariesContent.svelte";
  import { t } from "../shared/messages.ts";
  import FullScreenView from "./FullScreenView.svelte";

  let {
    dictionaries,
    installAvailable,
    commands,
    ...view
  }: Omit<ComponentProps<typeof FullScreenView>, "title" | "children"> & {
    dictionaries: DictionariesView;
    /** The value of `App.installAvailable` (BUILD-19). */
    installAvailable: boolean;
  } = $props();
</script>

<FullScreenView title={t("dictionaries.title")} {commands} {...view}>
  <DictionariesContent {dictionaries} {installAvailable} {commands} />
</FullScreenView>
