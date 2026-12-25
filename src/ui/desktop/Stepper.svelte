<!--
@component A value between the button that takes it one step down and the one
that takes it one step up: the font size and the Subtitle offset of a track in
the Subtitles menu (PLAY-13).
-->
<script lang="ts">
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  /** One of the two buttons, which shows an icon only. */
  interface StepButton {
    /** The name of the button. */
    label: string;
    /**
     * Whether the button can do no more. It is only marked as unusable: a
     * disabled one would drop the focus. So `onclick` still runs.
     */
    unusable?: boolean;
    /** Takes the step. */
    onclick: () => void;
  }

  let {
    minus,
    value,
    plus,
  }: {
    minus: StepButton;
    /** The value as it is shown. */
    value: string;
    plus: StepButton;
  } = $props();
</script>

<div class="stepper">
  <Button
    label={minus.label}
    aria-disabled={minus.unusable}
    onclick={minus.onclick}
  >
    <Icon name="minus" />
  </Button>
  <span>{value}</span>
  <Button
    label={plus.label}
    aria-disabled={plus.unusable}
    onclick={plus.onclick}
  >
    <Icon name="plus" />
  </Button>
</div>

<style>
  .stepper {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  /* One width for the usual values, so the buttons around it do not move. */
  span {
    min-width: 4rem;
    text-align: center;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
