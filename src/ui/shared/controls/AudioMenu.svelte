<!--
@component The button that opens the Audio menu, and the menu, which lists the
Audio tracks of the video (PLAY-25). A video with fewer than two has neither.
-->
<script lang="ts">
  import type { AudioTrack } from "../../../core/audio/audio-track.ts";
  import type { Commands } from "../../../core/commands.ts";
  import type { PlaybackSession } from "../../../core/player.ts";
  import { audioTrackDetails, audioTrackText } from "../audio-track-text.ts";
  import { audioTrackCommand } from "../control-commands.ts";
  import { t } from "../messages.ts";
  import PanelMenu from "./PanelMenu.svelte";
  import RadioItem from "./RadioItem.svelte";

  let {
    playbackSession,
    commands,
    abovePanel,
    coveredTop,
    open = $bindable(false),
  }: {
    playbackSession: PlaybackSession;
    commands: Commands;
    /** As in PanelMenu. */
    abovePanel?: boolean;
    /** As in PanelMenu. */
    coveredTop?: number;
    /** As in PanelMenu. */
    open?: boolean;
  } = $props();
  const { audioTracks, currentAudioTrack } = $derived(playbackSession);

  /**
   * Runs the command of a row and closes the menu. The row of an Audio track that
   * cannot be played is only marked as unusable, so that the keys reach it and a
   * screen reader reads why: it does nothing.
   */
  function choose({ number, playable }: AudioTrack, close: () => void) {
    if (!playable) return;
    commands.run(audioTrackCommand(number));
    close();
  }
</script>

<!-- Also when only one can be played: the menu tells why there is no choice. -->
{#if audioTracks.length > 1}
  <PanelMenu
    text={t("panel.audio")}
    label={t("panel.audio")}
    {abovePanel}
    {coveredTop}
    bind:open
  >
    {#snippet children(close)}
      {#each audioTracks as track (track.number)}
        <RadioItem
          checked={track.number === $currentAudioTrack}
          aria-disabled={!track.playable}
          onclick={() => choose(track, close)}
        >
          <span class="name">{audioTrackText(track)}</span>
          <span class="details">{audioTrackDetails(track)}</span>
        </RadioItem>
      {/each}
    {/snippet}
  </PanelMenu>
{/if}

<style>
  /* Two lines, with the space between them kept for a screen reader. */
  .name,
  .details {
    display: block;
    /* A long name takes more lines, not more of a wide window. */
    max-width: 19rem;
    overflow-wrap: anywhere;
  }

  .details {
    font-size: 0.8125rem;
    font-weight: normal;
  }
</style>
