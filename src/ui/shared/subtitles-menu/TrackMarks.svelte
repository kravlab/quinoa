<!--
@component The marks on the row of a Subtitle track, one for each thing that is
wrong with its text, for as long as it is (ERR-4, ERR-10, ERR-11): the sign of
its level, its sentence and a button for each of its actions. The Notice has
told it already, so a mark is no alert.
-->
<script lang="ts">
  import type { Commands } from "../../../core/commands.ts";
  import type { SubtitleTrack } from "../../../core/subtitles/subtitle-track.ts";
  import { handFocusOn } from "../focus.ts";
  import ReportContent from "../reports/ReportContent.svelte";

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

  // A mark takes its buttons away, maybe the one with the focus. The marks of a
  // track that goes are left to its row.
  $effect.pre(() => {
    // Read first, so that the effect follows it also while there is no list.
    const codes: string[] = $problems.map((problem) => problem.code);
    for (const mark of list?.querySelectorAll("li") ?? []) {
      if (!codes.includes(mark.dataset["code"]!)) handFocusOn(mark, refocus);
    }
  });
</script>

{#if $problems.length > 0}
  <ul bind:this={list}>
    <!-- A track has each code at most once. -->
    {#each $problems as problem (problem.code)}
      <li data-code={problem.code}>
        <ReportContent
          report={problem}
          {commands}
          onaction={(call) => commands.run(call)}
        />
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
</style>
