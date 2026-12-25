<!--
@component The feedback message about a change just made, in the centre of the
video area, which its parent gives it (SUB-37, SUB-42). It is not a Notice.
The UI around it gives `--panel` and `--line`, the colours of its ground and its
border; the mobile UI, which comes later, will give them too.
-->
<script module lang="ts">
  /** How long a message is shown (SUB-37). */
  const SHOWN_MS = 2_000;
</script>

<script lang="ts">
  import type { Feedback } from "../../core/feedback.ts";
  import { read } from "../../core/observable.ts";
  import type { PlaybackSession } from "../../core/player.ts";
  import { feedbackText } from "./feedback-text.ts";

  let { playbackSession }: { playbackSession: PlaybackSession } = $props();
  const feedback = $derived(playbackSession.feedback);
  /** The message on the screen; null while there is none. */
  let shown = $state.raw<Feedback | null>(null);

  // Core tells every message as a new object, also one equal to the last, so
  // each one begins its own time. What is there when this begins to follow a
  // session was said before: it is old.
  $effect(() => {
    const old = read(feedback);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = feedback.subscribe((message) => {
      if (!message || message === old) return;
      shown = message;
      clearTimeout(timer);
      timer = setTimeout(() => (shown = null), SHOWN_MS);
    });
    // A message goes with its session.
    return () => {
      unsubscribe();
      clearTimeout(timer);
      shown = null;
    };
  });
</script>

<!-- The live region stays, so that a message that comes into it is announced. -->
<div class="feedback-area" aria-live="polite">
  {#if shown}
    <p role="status" data-testid="feedback">{feedbackText(shown)}</p>
  {/if}
</div>

<style>
  /* Above the subtitles, the panel and the menu: it takes no input from them. */
  .feedback-area {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: grid;
    place-items: center;
    padding: 0.5rem;
    box-sizing: border-box;
    pointer-events: none;
  }

  /* White on a dark ground, readable over any picture (WCAG 2.2 AA). */
  p {
    margin: 0;
    padding: 0.5rem 1rem;
    /* Sets it off from a dark picture, and from the panel and the menu. */
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    color: #ffffff;
    font-size: 1.25rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: center;
    /* A narrow window gets two lines of about the same length. */
    text-wrap: balance;
  }
</style>
