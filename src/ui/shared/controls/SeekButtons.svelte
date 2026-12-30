<!--
@component The buttons that move through the video: 5 s back and forward, and
from Cue to Cue (PLAY-9).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let { commands }: { commands: Commands } = $props();
</script>

<div>
  <Button
    label={t("panel.seek-back")}
    onclick={() => commands.run(SHARED_BUTTONS.seekBack)}
  >
    <Icon name="back" />
  </Button>
  <Button
    label={t("panel.previous-cue")}
    onclick={() => commands.run(SHARED_BUTTONS.previousCue)}
  >
    <Icon name="previous-cue" />
  </Button>
  <Button
    label={t("panel.cue-start")}
    onclick={() => commands.run(SHARED_BUTTONS.cueStart)}
  >
    <Icon name="cue-start" />
  </Button>
  <Button
    label={t("panel.next-cue")}
    onclick={() => commands.run(SHARED_BUTTONS.nextCue)}
  >
    <Icon name="next-cue" />
  </Button>
  <Button
    label={t("panel.seek-forward")}
    onclick={() => commands.run(SHARED_BUTTONS.seekForward)}
  >
    <Icon name="forward" />
  </Button>
</div>

<style>
  /* One item of the panel, so that a narrow window does not part the buttons.
     Without a gap they fit beside Play and Stop in a desktop window of 320 px;
     the padding of each keeps the icons apart. */
  div {
    display: flex;
    flex: none;
  }
</style>
