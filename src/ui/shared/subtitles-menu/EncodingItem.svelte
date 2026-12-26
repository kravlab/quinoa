<!--
@component The Encoding item of a loaded Subtitle track: a button that tells the
encoding the file is read in, and the list of encodings that it opens in the
Subtitles menu (SUB-5, SUB-39).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import {
    ENCODING_GROUPS,
    type Encoding,
  } from "../../../core/subtitles/encodings.ts";
  import type { SubtitleTrack } from "../../../core/subtitles/subtitle-track.ts";
  import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
  import { encodingCommand } from "../control-commands.ts";
  import RadioItem from "../controls/RadioItem.svelte";
  import { t } from "../messages.ts";
  import MenuList from "./MenuList.svelte";
  import type { SubtitlesMenuState } from "./subtitles-menu.svelte.ts";

  let {
    number,
    track,
    menu,
    commands,
  }: {
    number: TrackNumber;
    track: SubtitleTrack;
    menu: SubtitlesMenuState;
    commands: Commands;
  } = $props();

  const id = $props.id();
  const encoding = $derived(track.encoding);
  const automatic = $derived($encoding.chosenBy !== "manual");
  /** "Auto" with what it chose, while the choice is automatic. */
  const autoChosen = $derived(
    t("subtitles.auto-chosen", { encoding: $encoding.encoding }),
  );

  /** Reads the track in the encoding of an item; the menu stays open. */
  function choose(value: Encoding | "auto", close: () => void) {
    commands.run(encodingCommand(number, value));
    close();
  }
</script>

<!-- The current encoding is marked also while the checked item is "Auto". -->
{#snippet item(value: Encoding | "auto", text: string, close: () => void)}
  <RadioItem
    checked={value === (automatic ? "auto" : $encoding.encoding)}
    aria-current={value === $encoding.encoding ? "true" : undefined}
    onclick={() => choose(value, close)}
  >
    {text}
  </RadioItem>
{/snippet}

<!-- Only reaches the items of this list with its style. -->
<div class="encoding">
  <MenuList
    {number}
    item="encoding"
    {menu}
    text={t("subtitles.encoding", {
      encoding: automatic ? autoChosen : $encoding.encoding,
    })}
    label={t("subtitles.encoding-list")}
  >
    {#snippet children(close)}
      {@render item(
        "auto",
        automatic ? autoChosen : t("subtitles.auto"),
        close,
      )}
      {#each ENCODING_GROUPS as { script, encodings } (script)}
        <div role="group" aria-labelledby="{id}-{script}">
          <span id="{id}-{script}" class="script">
            {t(`encoding-group.${script}`)}
          </span>
          {#each encodings as name (name)}
            {@render item(name, name, close)}
          {/each}
        </div>
      {/each}
    {/snippet}
  </MenuList>
</div>

<style>
  /* No box of its own: the row is that of the MenuList. */
  .encoding {
    display: contents;
  }

  [role="group"] {
    display: grid;
    gap: 0.125rem;
  }

  .script {
    padding: 0.375rem 0.25rem 0;
    font-size: 0.875rem;
    font-weight: 600;
  }

  /* The encoding the file is read in, which Auto may have chosen. The look of
     the checked item wins. */
  .encoding :global([aria-current="true"]:not([aria-checked="true"])) {
    box-shadow: inset 0.25rem 0 0 var(--accent);
    color: var(--accent);
    font-weight: 600;
  }
</style>
