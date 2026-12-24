<!--
@component One of the two tracks in the Subtitles menu: what can be done with it
(PLAY-13, PLAY-27).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import type { TrackNumber } from "../../core/subtitles/track-number.ts";
  import { t } from "../shared/messages.ts";
  import { trackCommand } from "./bindings.ts";
  import Button from "./Button.svelte";
  import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";
  import TrackControls from "./TrackControls.svelte";
  import TrackMarks from "./TrackMarks.svelte";

  let {
    number,
    playbackSession,
    menu,
    commands,
  }: {
    number: TrackNumber;
    playbackSession: PlaybackSession;
    menu: SubtitlesMenuState;
    commands: Commands;
  } = $props();
  const id = $props.id();
  const track = $derived(playbackSession.tracks[number]);
  let row: HTMLElement;
  /** The Pick file button, which every row has. */
  let pick: HTMLElement;

  // An unloaded track takes its items away, maybe the one with the focus: the
  // focus would drop to the page, which closes the menu. It must move before
  // the items go.
  $effect.pre(() => {
    if (!$track && row?.contains(document.activeElement)) pick.focus();
  });
</script>

<div class="track" role="group" aria-labelledby={id} bind:this={row}>
  <span {id} class="title">
    {t("subtitles.track", { number: String(number) })}
  </span>
  {#if $track}
    <span class="file">{$track.fileName}</span>
    <!-- Above the items, so that no list below moves their buttons. -->
    <TrackMarks track={$track} {commands} refocus={() => pick.focus()} />
  {/if}
  <div class="items">
    <Button
      onclick={() => commands.run(trackCommand("sub.pick-file", number))}
      {@attach (element: HTMLElement) => {
        pick = element;
      }}
    >
      {t("subtitles.pick-file")}
    </Button>
    {#if $track}
      <TrackControls {number} track={$track} {menu} {commands} />
    {/if}
  </div>
</div>

<style>
  .track {
    display: grid;
    /* A long file name breaks instead of widening the menu. */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }

  .title {
    font-weight: 600;
  }

  /* A file name may be one long word. */
  .file {
    overflow-wrap: anywhere;
  }

  .items {
    display: flex;
    /* A narrow window gets more rows, not controls beyond the edge. */
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
</style>
