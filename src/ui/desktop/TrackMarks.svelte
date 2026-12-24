<!--
@component The marks on the row of a Subtitle track, one for each thing that is
wrong with its text, for as long as it is (ERR-4, ERR-10, ERR-11): the sign of
its level, its sentence and a button for each of its actions. The Notice has
told it already, so a mark is no alert.
-->
<script lang="ts">
  import { actionsOf, CODES, type CodeId } from "../../core/codes.ts";
  import type { Commands } from "../../core/commands.ts";
  import type { SubtitleTrack } from "../../core/subtitles/subtitle-track.ts";
  import { t } from "../shared/messages.ts";
  import { reportText } from "../shared/report-text.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let {
    track,
    commands,
    refocus,
  }: {
    track: SubtitleTrack;
    commands: Commands;
    /** Takes the focus from a mark that is about to go. */
    refocus: () => void;
  } = $props();
  const problems = $derived(track.problems);
  // State, as the list comes and goes with the problems.
  let list = $state<HTMLElement | null>(null);

  // A mark takes its buttons away, maybe the one with the focus: the focus would
  // drop to the page, which closes the menu. It must move before the mark goes.
  // The marks of a track that goes are left to its row.
  $effect.pre(() => {
    // Read first, so that the effect follows it also while there is no list.
    const codes: string[] = $problems.map((problem) => problem.code);
    const active = document.activeElement;
    if (!list?.contains(active)) return;
    const code = active?.closest("li")?.dataset["code"];
    if (code && !codes.includes(code)) refocus();
  });

  /** Whether a code is an error, and not a warning. */
  const isError = (code: CodeId) => CODES[code].level === "error";
</script>

{#if $problems.length > 0}
  <ul bind:this={list}>
    <!-- A track has each code at most once. -->
    {#each $problems as problem (problem.code)}
      <li data-code={problem.code}>
        <span class={["sign", { error: isError(problem.code) }]}>
          <Icon name={isError(problem.code) ? "error" : "warning"} />
        </span>
        <div class="content">
          <span>{reportText(problem)}</span>
          {#each actionsOf(problem) as call (call.id)}
            <Button onclick={() => commands.run(call)}>
              {t(`command.${call.id}`)}
            </Button>
          {/each}
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0 0.625rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
  }

  .sign {
    padding-top: 0.4375rem;
    color: var(--accent);
  }

  .error {
    color: var(--error);
  }

  .content {
    display: grid;
    flex: 1;
    justify-items: start;
    gap: 0.625rem;
    padding: 0.5rem 0;
    /* A file name may be one long word. */
    overflow-wrap: anywhere;
  }
</style>
