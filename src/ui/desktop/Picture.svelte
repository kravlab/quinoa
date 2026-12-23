<!--
@component Where the engine of the open video shows its picture. The engine
creates its own surface in here, of whatever kind (ARCH-10, SEAM-1).
-->
<script lang="ts">
  import type { PlaybackSession } from "../../core/player.ts";

  let { session }: { session: PlaybackSession } = $props();
</script>

<!-- Runs again for each new session, whose engine is shown in the same place. -->
<div class="picture" {@attach (container) => session.showIn(container)}></div>

<style>
  .picture {
    position: absolute;
    inset: 0;
    /* No surface may cover the control panel. */
    overflow: hidden;
  }

  /* The surface comes from the engine, so no class of this component is on it. */
  .picture > :global(*) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
