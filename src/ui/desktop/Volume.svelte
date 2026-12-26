<!--
@component The mute button and the volume slider (PLAY-8). The slider shows the
volume also while muted, and setting it turns the sound on (PLAY-26).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { Sound } from "../../core/sound.ts";
  import { volumeCommand } from "../shared/control-commands.ts";
  import MuteButton from "../shared/controls/MuteButton.svelte";
  import { t } from "../shared/messages.ts";

  let { sound, commands }: { sound: Sound; commands: Commands } = $props();
  const percent = $derived(String(Math.round(sound.volume * 100)));
</script>

<div>
  <MuteButton {sound} {commands} />
  <input
    type="range"
    min="0"
    max="1"
    step="0.01"
    value={sound.volume}
    aria-label={t("panel.volume")}
    aria-valuetext={t("volume.percent", { percent })}
    oninput={({ currentTarget }) =>
      commands.run(volumeCommand(currentTarget.valueAsNumber))}
  />
</div>

<style>
  /* One item of the panel, so that a narrow window does not part the two. */
  div {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.5rem;
  }

  input {
    flex: none;
    width: 6rem;
  }
</style>
