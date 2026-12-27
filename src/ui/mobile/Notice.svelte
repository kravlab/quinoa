<!-- @component One Notice of the stack (ERR-6, ERR-16). -->
<script lang="ts">
  import type { TouchEventHandler } from "svelte/elements";

  import type { Commands } from "../../core/commands.ts";
  import type { Notice } from "../../core/notices.ts";
  import NoticeCard from "../shared/notices/NoticeCard.svelte";
  import { swipeAway } from "./swipe.ts";

  let {
    notice,
    installAvailable,
    commands,
    onclose,
  }: {
    notice: Notice;
    /** The value of `App.installAvailable` (BUILD-19). */
    installAvailable: boolean;
    commands: Commands;
    onclose: () => void;
  } = $props();

  let fingerOn = $state(false);
  let hovered = $state(false);

  /**
   * Notes whether a finger is on the Notice, or on anything in it. The events of
   * the touch tell it and not those of the pointer, which the browser cancels
   * when it begins to scroll while the finger is still down.
   */
  const ontouch: TouchEventHandler<HTMLElement> = ({
    touches,
    currentTarget,
  }) => {
    fingerOn = [...touches].some(
      ({ target }) => target instanceof Node && currentTarget.contains(target),
    );
  };

  /** Notes whether a mouse is over the Notice; `ontouch` has the fingers. */
  const onhover = ({ type, pointerType }: PointerEvent) => {
    hovered = type === "pointerenter" && pointerType !== "touch";
  };
</script>

<!-- The time of a warning stands still while a finger is on it or a mouse over it
     (ERR-6). A sideways move is a swipe, a vertical one scrolls a stack too high. -->
<NoticeCard
  {notice}
  {installAvailable}
  {commands}
  {onclose}
  held={fingerOn || hovered}
  actionsInRow
  style="touch-action: pan-y"
  {@attach swipeAway(() => onclose())}
  onpointerenter={onhover}
  onpointerleave={onhover}
  ontouchstart={ontouch}
  ontouchend={ontouch}
  ontouchcancel={ontouch}
/>
