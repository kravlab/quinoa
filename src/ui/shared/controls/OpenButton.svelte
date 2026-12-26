<!-- @component The button of the control panel that opens another file (UI-9). -->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import Button from "./Button.svelte";

  let { commands }: { commands: Commands } = $props();
</script>

<Button onclick={() => commands.run(SHARED_BUTTONS.openFile)}>
  {t("panel.open")}
</Button>
