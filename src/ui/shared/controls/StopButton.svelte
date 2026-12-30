<!-- @component The button that stops the video (PLAY-1). -->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let { commands }: { commands: Commands } = $props();
</script>

<Button
  label={t("panel.stop")}
  onclick={() => commands.run(SHARED_BUTTONS.stop)}
>
  <Icon name="stop" />
</Button>
