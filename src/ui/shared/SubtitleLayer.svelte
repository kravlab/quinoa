<!--
@component Quinoa's own subtitle layer: the Active Cues of Track 1 and Track 2
over the picture of the video (ARCH-10, SUB-34). It fills the video area, which
its parent gives it.
-->
<script lang="ts">
  import type { PlaybackSession } from "../../core/player.ts";
  import SubtitleTrackCues from "./SubtitleTrackCues.svelte";

  let {
    playbackSession,
    coveredBottom = 0,
    coveredTop = 0,
  }: {
    playbackSession: PlaybackSession;
    /** How much of the bottom of the video area something covers, in CSS px. */
    coveredBottom?: number;
    /** How much of the top of the video area something covers, in CSS px. */
    coveredTop?: number;
  } = $props();
  const playback = $derived(playbackSession.playback);
  const pictureSize = $derived($playback.pictureSize);
  const track1 = $derived(playbackSession.tracks[1]);
  const track2 = $derived(playbackSession.tracks[2]);
</script>

<div class="subtitles" data-testid="subtitles">
  {#if $track1 && pictureSize}
    <SubtitleTrackCues
      number={1}
      track={$track1}
      {pictureSize}
      covered={coveredBottom}
    />
  {/if}
  {#if $track2 && pictureSize}
    <SubtitleTrackCues
      number={2}
      track={$track2}
      {pictureSize}
      covered={coveredTop}
    />
  {/if}
</div>

<style>
  .subtitles {
    position: absolute;
    inset: 0;
    /* What cqw and cqh in the tracks measure: the video area. */
    container-type: size;
    /* The pointer goes to the picture under the text. */
    pointer-events: none;
  }
</style>
