<!-- @component One Notice of the stack (ERR-6, ERR-16). -->
<script module lang="ts">
  import type { Notice } from "../../core/notices.ts";

  /** How long a warning is shown in all (ERR-6). */
  const WARNING_MS = 6_000;

  /**
   * How much of that time each warning has left once it has been shown. It is
   * the Notice's own, not the component's: a warning that newer Notices push out
   * loses its component and comes back with another one.
   */
  const timeLeftMs = new WeakMap<Notice, number>();
</script>

<script lang="ts">
  import type { ActionCall } from "../../core/code-actions.ts";
  import { CODES } from "../../core/codes.ts";
  import type { Commands } from "../../core/commands.ts";
  import CloseButton from "../shared/controls/CloseButton.svelte";
  import { t } from "../shared/messages.ts";
  import ReportContent from "../shared/reports/ReportContent.svelte";
  import { swipeAway } from "./swipe.ts";

  let {
    notice,
    commands,
    onclose,
  }: { notice: Notice; commands: Commands; onclose: () => void } = $props();
  const { level } = $derived(CODES[notice.code]);
  const isError = $derived(level === "error");

  /** What the Notice is drawn on. */
  let element: HTMLElement;
  let fingerOn = $state(false);
  let hovered = $state(false);

  // An error stays until it is closed (ERR-6). The time of a warning runs while
  // it is on the screen, with no finger on it and no mouse over it.
  $effect(() => {
    if (isError || fingerOn || hovered) return;
    const shown = notice;
    const leftMs = timeLeftMs.get(shown) ?? WARNING_MS;
    const startedAt = performance.now();
    const timer = setTimeout(() => onclose(), leftMs);
    return () => {
      clearTimeout(timer);
      timeLeftMs.set(shown, leftMs - (performance.now() - startedAt));
    };
  });

  /**
   * Notes whether a finger is on the Notice, or on anything in it. The events of
   * the touch tell it and not those of the pointer, which the browser cancels
   * when it begins to scroll while the finger is still down.
   */
  function ontouch({ touches }: TouchEvent) {
    fingerOn = [...touches].some(
      ({ target }) => target instanceof Node && element.contains(target),
    );
  }

  /** Notes whether a mouse is over the Notice; `ontouch` has the fingers. */
  const onhover = ({ type, pointerType }: PointerEvent) => {
    hovered = type === "pointerenter" && pointerType !== "touch";
  };

  /** Runs one of the actions, which also closes the Notice (ERR-6). */
  function act(call: ActionCall) {
    commands.run(call);
    onclose();
  }
</script>

<div
  class="notice"
  role={isError ? "alert" : "status"}
  bind:this={element}
  {@attach swipeAway(() => onclose())}
  onpointerenter={onhover}
  onpointerleave={onhover}
  ontouchstart={ontouch}
  ontouchend={ontouch}
  ontouchcancel={ontouch}
>
  <ReportContent report={notice} actionsInRow onaction={act} />
  <CloseButton label={t("notice.close")} onclick={onclose} />
</div>

<style>
  .notice {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.5rem 0.5rem 0.5rem 0.875rem;
    /* Sets it off from a dark picture. */
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    pointer-events: auto;
    /* A sideways move is a swipe, a vertical one scrolls a stack too high. */
    touch-action: pan-y;
  }
</style>
