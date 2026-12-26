<!--
@component The mute button (PLAY-8). Its label says what a click does, its icon
whether the sound is off now.
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import type { Sound } from "../../../core/sound.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let { sound, commands }: { sound: Sound; commands: Commands } = $props();
</script>

<Button
  label={sound.muted ? t("panel.unmute") : t("panel.mute")}
  onclick={() => commands.run(SHARED_BUTTONS.mute)}
>
  <Icon name={sound.muted ? "muted" : "volume"} />
</Button>
