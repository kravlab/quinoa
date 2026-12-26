<!--
@component The Translation pop-up of the desktop UI: a panel at the clicked Word,
beside its Cue (POP-16).
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { DictionariesView } from "../../core/dictionaries/dictionaries.ts";
  import type { PopUp } from "../../core/translation/pop-up.ts";
  import TranslationPanel from "../shared/translation/TranslationPanel.svelte";

  let {
    popUp,
    dictionaries,
    commands,
  }: {
    popUp: PopUp;
    dictionaries: DictionariesView;
    commands: Commands;
  } = $props();
</script>

<!-- Towards the centre of the video, from either edge. -->
<div class={["place", popUp.word.track === 1 ? "above" : "below"]}>
  <TranslationPanel {popUp} {dictionaries} {commands} />
</div>

<style>
  /* The room of the panel, between the area's edge and the Cue. The subtitle
     layer names the anchors; it stands before this component in the document,
     and both have the video area as their containing block, without which the
     browser would not find them. */
  .place {
    position: absolute;
    position-anchor: --clicked-word;
    /* Over the messages and the control panel with its menus, which stand after
       the video area in the document. */
    z-index: 2;
    /* Centred on the Word, but shifted to stay between these edges. */
    right: 0.5rem;
    left: 0.5rem;
    display: flex;
    flex-direction: column;
    justify-self: anchor-center;
    /* Percentages here are of the video area (POP-22). */
    width: min(400px, 90%);
    /* Only the panel in it takes the pointer from what lies behind. */
    pointer-events: none;
  }

  /* From the Cue half the area's height away, or to its edge if that is nearer
     (POP-22). */
  .above {
    top: max(0px, anchor(--clicked-cue top) - 50%);
    bottom: anchor(--clicked-cue top);
    justify-content: flex-end;
  }

  .below {
    top: anchor(--clicked-cue bottom);
    bottom: max(0px, anchor(--clicked-cue bottom) - 50%);
  }
</style>
