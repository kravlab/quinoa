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
   * Where the user has put the slider. It stays there while it is dragged, and
   * after its release until the video reports again: a paused video tells its
   * new time only once it has found the picture, and until then the old one.
   */
  let held = $state.raw<{ ms: number; releasedAt: Playback | null } | null>(
    null,
  );

  const known = $derived(playback.durationMs !== null);
  const isHeld = $derived(!held?.releasedAt || held.releasedAt === playback);
  const timeMs = $derived(held && isHeld ? held.ms : playback.timeMs);
  const time = $derived(formatTime(timeMs));
  const duration = $derived(formatTime(playback.durationMs));

  /** Holds the slider where the user drags or steps it, and seeks there. */
  function oninput({ currentTarget }: { currentTarget: HTMLInputElement }) {
    const ms = Math.round(currentTarget.valueAsNumber);
    held = { ms, releasedAt: null };
    commands.run(seekCommand(ms));
  }

  /** The browser sends this when the slider is released, or a key has moved it. */
  function onchange() {
    if (held) held = { ms: held.ms, releasedAt: playback };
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
    flex: 1;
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
