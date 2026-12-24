<!--
@component Shows how far the open video is and moves it to another time (PLAY-1).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { Playback } from "../../core/player-engine.ts";
  import { t } from "../shared/messages.ts";
  import { formatTime } from "../shared/time.ts";
  import { seekCommand } from "./bindings.ts";

  let { playback, commands }: { playback: Playback; commands: Commands } =
    $props();

  /**
   * Where the user drags the slider, which the playing video must not take away
   * from under the pointer; null while the slider follows the video.
   */
  let draggedMs = $state.raw<number | null>(null);

  const known = $derived(playback.durationMs !== null);
  const timeMs = $derived(draggedMs ?? playback.timeMs);
  const time = $derived(formatTime(timeMs));
  const duration = $derived(formatTime(playback.durationMs));

  /** Holds the slider where the user drags or steps it, and seeks there. */
  function oninput({ currentTarget }: { currentTarget: HTMLInputElement }) {
    draggedMs = Math.round(currentTarget.valueAsNumber);
    commands.run(seekCommand(draggedMs));
  }

  /** The browser sends this when the slider is released, or a key has moved it. */
  function onchange() {
    // The video is at the new time already (PlayerEngine.seekTo).
    draggedMs = null;
  }
</script>

<!-- `max` comes before `value`, which the browser limits to it. With a step the
     arrow keys would move by one; without one they move by 1 % of the video. -->
<input
  type="range"
  min="0"
  max={playback.durationMs}
  step="any"
  value={timeMs}
  disabled={!known}
  aria-label={t("panel.position")}
  aria-valuetext={known
    ? t("time.position", { time, duration })
    : t("time.position-only", { time })}
  {oninput}
  {onchange}
/>
<span>{t("panel.times", { time, duration })}</span>

<style>
  input {
    /* Takes what the row has left, and moves to the next one rather than
       shrinking below a length that can be dragged along. */
    flex: 1 1 8rem;
    min-width: 0;
    height: 1.5rem;
    margin: 0;
    accent-color: var(--accent);
    cursor: pointer;
  }

  input:disabled {
    cursor: default;
  }

  input:focus-visible {
    border-radius: 0.375rem;
  }

  span {
    /* Keeps the slider from changing its width with every second. */
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
