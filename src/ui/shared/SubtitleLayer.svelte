<!--
@component Quinoa's own subtitle layer: the Active Cues of Track 1 over the
picture of the video, at its bottom (ARCH-10, SUB-34, SUB-35, SUB-36, SUB-41).
It fills the video area, which its parent gives it, and draws the text only,
never as markup.
-->
<script lang="ts">
  import type { PlaybackSession } from "../../core/player.ts";

  let {
    playbackSession,
    coveredBottom = 0,
  }: {
    playbackSession: PlaybackSession;
    /** How much of the bottom of the video area something covers, in CSS px. */
    coveredBottom?: number;
  } = $props();
  const playback = $derived(playbackSession.playback);
  const pictureSize = $derived($playback.pictureSize);
  const track1 = $derived(playbackSession.track1);
  const activeCues = $derived($track1?.activeCues);
</script>

<div class="subtitles" data-testid="subtitles">
  {#if $track1 && pictureSize}
    <div
      class="stack"
      style:--ratio={pictureSize.width / pictureSize.height}
      style:--font-percent={$track1.fontSizePercent}
      style:--covered="{coveredBottom}px"
    >
      {#each $activeCues as cue (cue)}
        <p>
          {#each cue.runs as run, at (at)}<span
              class={{
                italic: run.italic,
                bold: run.bold,
                underline: run.underline,
              }}
              style:color={run.colour}
            >
              {run.text}
            </span>{/each}
        </p>
      {/each}
    </div>
  {/if}
</div>

<style>
  .subtitles {
    position: absolute;
    inset: 0;
    /* What cqw and cqh below measure: the video area. */
    container-type: size;
    /* The pointer goes to the picture under the text. */
    pointer-events: none;
  }

  /* The first Cue is at the bottom edge, later ones towards the centre. */
  .stack {
    /* The picture as shown, without the black bars: fitted into the area. */
    --picture-width: min(100cqw, 100cqh * var(--ratio));
    --picture-height: min(100cqh, 100cqw / var(--ratio));

    position: absolute;
    /* 5 % of the picture above its bottom edge, or higher to clear what covers
       the area from below (PLAY-11): that counts from the area's edge, and the
       outline, 0.08em around the letters, clears it too. */
    bottom: max(
      (100cqh - var(--picture-height)) / 2 + var(--picture-height) * 0.05,
      var(--covered) + 0.08em
    );
    left: calc((100cqw - var(--picture-width) * 0.9) / 2);
    display: flex;
    flex-direction: column-reverse;
    align-items: center;
    width: calc(var(--picture-width) * 0.9);
    color: #ffffff;
    font-family: system-ui, sans-serif;
    font-size: calc(var(--picture-height) * var(--font-percent) / 100);
    /* Room in each line for the outline, so that no line paints below its box. */
    line-height: 1.3;
    text-align: center;
    /* An outline of 8 % of the font size on each side (SUB-41): black copies of
       the text, moved 0.08em to eight sides (0.057em on each axis is 0.08em
       along a diagonal). They lie behind the letters and the underlines, which a
       text stroke would paint over. */
    text-shadow:
      0.08em 0 #000000,
      0.057em 0.057em #000000,
      0 0.08em #000000,
      -0.057em 0.057em #000000,
      -0.08em 0 #000000,
      -0.057em -0.057em #000000,
      0 -0.08em #000000,
      0.057em -0.057em #000000;
  }

  p {
    max-width: 100%;
    margin: 0;
    /* A word longer than a line is broken, and does not widen its Cue. */
    overflow-wrap: anywhere;
    /* The line breaks of the text are breaks on the screen; a space where a
       line wraps takes no room. */
    white-space: pre-line;
  }

  .italic {
    font-style: italic;
  }

  .bold {
    font-weight: bold;
  }

  .underline {
    text-decoration-line: underline;
  }
</style>
