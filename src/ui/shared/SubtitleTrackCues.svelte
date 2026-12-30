<!--
@component The Active Cues of one Subtitle track over the picture of the video,
drawn as text only, never as markup (ARCH-10, SUB-35, SUB-36, SUB-41). A click
on a Word opens the Translation pop-up for it (POP-7). Its parent fills the
video area and is a size container, which it measures.
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { PictureSize } from "../../core/player-engine.ts";
  import type { Cue, StyledRun } from "../../core/subtitles/model.ts";
  import type { SubtitleTrack } from "../../core/subtitles/subtitle-track.ts";
  import type { TrackNumber } from "../../core/subtitles/track-number.ts";
  import {
    splitWords,
    type ClickedWord,
    type CueWord,
  } from "../../core/subtitles/words.ts";

  let {
    number,
    track,
    pictureSize,
    covered,
    commands,
    clicked,
  }: {
    number: TrackNumber;
    track: SubtitleTrack;
    pictureSize: PictureSize;
    /** How much of the video area something covers at the edge, in CSS px. */
    covered: number;
    commands: Commands;
    /** The Word of either track that the Translation pop-up is open for. */
    clicked: ClickedWord | undefined;
  } = $props();
  const visible = $derived(track.visible);
  const activeCues = $derived(track.activeCues);
  const fontSizePercent = $derived(track.fontSizePercent);

  /** Whether the Translation pop-up is open for this Word of `cue` (POP-15). */
  const isClicked = (cue: Cue, word: CueWord) =>
    clicked?.track === number &&
    clicked.cue === cue &&
    clicked.word.start === word.start;

  /** Opens the Translation pop-up for a clicked Word of `cue`. */
  function open(cue: Cue, word: CueWord) {
    commands.run({
      id: "pop.open",
      args: { word: { track: number, cue, word } },
    });
  }
</script>

<!-- Runs of one style each. No space may come between two of them: it would be
     text of the Cue. -->
{#snippet styled(runs: readonly StyledRun[])}
  {#each runs as run (run)}<span
      class={{
        italic: run.italic,
        bold: run.bold,
        underline: run.underline,
      }}
      style:color={run.colour}
    >
      {run.text}
    </span>{/each}
{/snippet}

<!-- A hidden track draws nothing; its list stays current meanwhile (SUB-27).
     Track 1 is at the bottom and Track 2 at the top, not settable (SUB-34). -->
{#if $visible}
  <div
    class={[
      "stack",
      number === 1 ? "bottom" : "top",
      { "pop-up-open": clicked },
    ]}
    data-testid="track-{number}"
    style:--ratio={pictureSize.width / pictureSize.height}
    style:--font-percent={$fontSizePercent}
    style:--covered="{covered}px"
  >
    {#each $activeCues as cue (cue)}
      <p>
        {#each splitWords(cue) as { word, runs } (runs)}{#if word}
            <!-- Words are not reachable by keyboard in the MVP, so they have no
                 role, tabindex or key handler. The capture handler is on the
                 Word itself, where Svelte would put a plain one on the root:
                 Chrome gives a tap to the nearest element that it can tell
                 takes one, such as the bottom sheet below the Word (POP-18). -->
            <span
              class={["word", { clicked: isClicked(cue, word) }]}
              onclickcapture={() => open(cue, word)}
            >
              {@render styled(runs)}
            </span>{:else}{@render styled(runs)}{/if}{/each}
      </p>
    {/each}
  </div>
{/if}

<style>
  /* The first Cue is at the track's edge, later ones towards the centre
     (SUB-35). */
  .stack {
    /* The picture as shown, without the black bars: fitted into the area. */
    --picture-width: min(100cqw, 100cqh * var(--ratio));
    --picture-height: min(100cqh, 100cqw / var(--ratio));
    /* From the area's edge: 5 % of the picture inside the picture's edge, or
       further to clear what covers the area there (PLAY-11): that counts from
       the area's edge, and the outline, 0.08em around the letters, clears it
       too. */
    --distance: max(
      (100cqh - var(--picture-height)) / 2 + var(--picture-height) * 0.05,
      var(--covered) + 0.08em
    );
    /* The translucent background behind a highlighted Word (SUB-41). */
    --highlight: rgb(255 255 255 / 0.3);

    position: absolute;
    left: calc((100cqw - var(--picture-width) * 0.9) / 2);
    display: flex;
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

  .bottom {
    bottom: var(--distance);
    flex-direction: column-reverse;
  }

  .top {
    top: var(--distance);
    flex-direction: column;
  }

  /* Large text of both tracks can meet above the bottom sheet, where Track 1 has
     to stay clickable (POP-18): it lies over Track 2, which is drawn later. */
  .bottom.pop-up-open {
    z-index: 1;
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

  /* Only Words take the pointer; the rest of the layer leaves it to the
     picture. */
  .word {
    pointer-events: auto;
    /* A double click is two clicks on the Word, not a selection of it. */
    user-select: none;
  }

  /* `:where` keeps the weight low, so that a UI that hides the pointer wins. */
  :where(.word) {
    cursor: pointer;
  }

  /* The highlight of SUB-41, behind the whole Word, across its style runs. The
     anchors are for the desktop Translation pop-up, which lies beside the Cue
     and at the Word (POP-16). */
  .clicked {
    background-color: var(--highlight);
    anchor-name: --clicked-word;
  }

  p:has(> .clicked) {
    anchor-name: --clicked-cue;
  }

  /* The same for the Word under the pointer (POP-15). Where nothing can hover,
     a tap would leave it behind. */
  @media (hover: hover) {
    .word:hover {
      background-color: var(--highlight);
    }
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
