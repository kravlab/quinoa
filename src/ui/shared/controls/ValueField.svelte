<!--
@component The value of a setting: a button that looks like plain text, and the
text field that it turns into, for typing another value (PLAY-13).
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { t } from "../messages.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";
  import { ValueFieldState, type TypedNumber } from "./value-field.svelte.ts";

  let {
    value,
    typed,
    onopenchange,
  }: {
    /** The value as it is shown, with its unit. */
    value: string;
    typed: TypedNumber;
    /** Told what holds the text field when it opens, and null when it closes. */
    onopenchange: (field: HTMLElement | null) => void;
  } = $props();
  const field = new ValueFieldState(
    () => typed,
    (root) => onopenchange(root),
  );
  onDestroy(() => field.destroy());
</script>

<!-- Only catches what happens to the field inside it. -->
<div
  class="value-field"
  role="presentation"
  bind:this={field.root}
  onkeydown={field.onkeydown}
  onmousedown={field.onmousedown}
  onfocusout={field.onfocusout}
>
  {#if field.valueShown}
    <button
      type="button"
      aria-label={typed.label}
      onclick={() => field.open()}
      bind:this={field.button}
    >
      {value}
    </button>
  {/if}
  {#if field.inputShown}
    {#if typed.signAndColon}
      <Button label={t("typed-value.change-sign")} onclick={field.changeSign}>
        <Icon name="plus-minus" />
      </Button>
    {/if}
    <input
      type="text"
      inputmode="decimal"
      autocomplete="off"
      enterkeyhint="done"
      aria-label={typed.name}
      aria-invalid={field.wrong || undefined}
      oninput={field.oninput}
      bind:this={field.input}
    />
    <span>{typed.unit}</span>
    {#if typed.signAndColon}
      <Button label={t("typed-value.insert-colon")} onclick={field.insertColon}>
        <Icon name="colon" />
      </Button>
    {/if}
  {/if}
</div>

<style>
  .value-field {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    /* Shrinks with its field where the row is narrow. */
    min-width: 0;
  }

  /* Plain text for the eye. One width for the usual values, so the buttons
     around it do not move. */
  button {
    min-width: max(4rem, var(--control-size, 0px));
    min-height: var(--control-size, auto);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    cursor: text;
  }

  input {
    box-sizing: border-box;
    flex: 0 1 6rem;
    width: 6rem;
    min-width: 0;
    min-height: var(--control-size, 2.25rem);
    padding: 0.25rem 0.375rem;
    border: 1px solid var(--line);
    border-radius: 0.375rem;
    background: var(--screen);
    color: var(--text);
    font: inherit;
    font-variant-numeric: tabular-nums;
  }

  /* Nearer than elsewhere, or it would touch the unit. */
  input:focus-visible {
    outline-offset: 0;
  }

  input[aria-invalid="true"] {
    border-color: var(--error);
    outline-color: var(--error);
  }
</style>
