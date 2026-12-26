<!--
@component The two buttons that move an imported dictionary by one place among the
others, and its Tab with it (DICT-25).
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import type { DictionaryRow } from "../../../core/dictionaries/dictionary-list.ts";
  import { moveCommand } from "../control-commands.ts";
  import Button from "../controls/Button.svelte";
  import Icon from "../controls/Icon.svelte";
  import { t } from "../messages.ts";
  import { placeAmongImported } from "./dictionary-place.ts";

  let {
    id,
    rows,
    commands,
  }: {
    /** The id of the dictionary. */
    id: string;
    /** The whole list, which the dictionary has its place in. */
    rows: readonly DictionaryRow[];
    commands: Commands;
  } = $props();
  const { place, isFirst, isLast } = $derived(placeAmongImported(rows, id));
</script>

<!-- At an end a button is only marked as unusable, or it would drop the focus. A
     click on it is safe: the command keeps the place within the list. -->
<div>
  <Button
    label={t("dictionaries.move-up")}
    aria-disabled={isFirst}
    onclick={() => commands.run(moveCommand(id, place - 1))}
  >
    <Icon name="up" />
  </Button>
  <Button
    label={t("dictionaries.move-down")}
    aria-disabled={isLast}
    onclick={() => commands.run(moveCommand(id, place + 1))}
  >
    <Icon name="down" />
  </Button>
</div>

<style>
  div {
    display: flex;
    flex: none;
    gap: 0.25rem;
  }
</style>
