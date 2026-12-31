<!--
@component A value between the button that takes it one step down and the one
that takes it one step up: the font size and the Subtitle offset of a track in
the Subtitles menu (PLAY-13).
-->
<script lang="ts">
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";
  import type { TypedNumber } from "./value-field.svelte.ts";
  import ValueField from "./ValueField.svelte";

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
    number,
    plus,
    onfieldchange,
  }: {
    minus: StepButton;
    /** The value as it is shown. */
    value: string;
    /** The number of the value, for the field that it can be typed in. */
    number: TypedNumber;
    plus: StepButton;
    /** Told what holds the field when it opens, and null when it closes. */
    onfieldchange: (field: HTMLElement | null) => void;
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
  <ValueField {value} {number} onopenchange={onfieldchange} />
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
    /* An open field shrinks where the row is narrow. */
    min-width: 0;
  }
</style>
