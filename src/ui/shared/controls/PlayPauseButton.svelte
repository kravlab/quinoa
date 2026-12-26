<!-- @component The button that plays or pauses the video, and says which (PLAY-1). -->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import type { Playback } from "../../../core/player-engine.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let { playback, commands }: { playback: Playback; commands: Commands } =
    $props();
</script>

<Button
  label={playback.paused ? t("panel.play") : t("panel.pause")}
  onclick={() => commands.run(SHARED_BUTTONS.playPause)}
>
  <Icon name={playback.paused ? "play" : "pause"} />
</Button>
