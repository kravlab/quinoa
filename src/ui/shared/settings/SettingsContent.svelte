<!--
@component What Settings of both UIs show: the choice of the UI, and that it
applies at the next start (UI-3), and the decoder of old video formats. It scrolls
where the UI around it bounds its height.
-->
<script lang="ts">
  import type { App } from "../../../core/app.ts";
  import type { Commands } from "../../../core/commands.ts";
  import { UI_CHOICES } from "../../../core/ui-choice.ts";
  import { uiChoiceCommand } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import { t } from "../messages.ts";
  import DecoderSetting from "./DecoderSetting.svelte";

  let {
    uiChoice,
    oldFormats,
    commands,
  }: {
    uiChoice: App["uiChoice"];
    oldFormats: App["oldFormats"];
    commands: Commands;
  } = $props();
  const id = $props.id();
</script>

<div class="content">
  <h3 id="{id}-title">{t("settings.ui")}</h3>
  <!-- Buttons and no radio inputs: with a video open the window takes the arrow
       keys, which those need. -->
  <div
    class="choices"
    role="group"
    aria-labelledby="{id}-title"
    aria-describedby="{id}-note"
  >
    {#each UI_CHOICES as choice (choice)}
      <Button
        aria-pressed={choice === $uiChoice}
        onclick={() => commands.run(uiChoiceCommand(choice))}
      >
        {t(`settings.ui.${choice}`)}
      </Button>
    {/each}
  </div>
  <p id="{id}-note">{t("settings.ui-note")}</p>
  <DecoderSetting {oldFormats} {commands} />
</div>

<style>
  .content {
    display: grid;
    gap: 0.75rem;
    min-height: 0;
    padding: 0.75rem;
    overflow-y: auto;
  }

  h3,
  p {
    margin: 0;
  }

  h3 {
    font-size: 1rem;
  }

  /* A narrow panel gets more rows, not buttons beyond its edge. */
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
