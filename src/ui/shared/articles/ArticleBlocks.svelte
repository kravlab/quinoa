<!--
@component The blocks of an article, one below another (POP-14). Everything a
dictionary wrote is a text here, never markup. The owner is a dark panel, whose
colour it gives as `ground`, so that the colours of the dictionary can be read on it
(UI-11).
-->
<script lang="ts">
  import type { ArticleBlock } from "./article-tree.ts";
  import { readableColour } from "./readable-colour.ts";

  let {
    blocks,
    ground,
  }: {
    blocks: readonly ArticleBlock[];
    /** The "#rrggbb" of what the blocks lie on. */
    ground: string;
  } = $props();
</script>

<!-- It calls itself for the lists, which are only a few levels deep. -->
{#snippet drawn(blocks: readonly ArticleBlock[])}
  {#each blocks as block (block)}
    {#if block.kind === "paragraph"}
      <!-- A space between the runs here would show. Svelte drops those at the ends
           of an element. -->
      <p>
        {#each block.runs as run (run)}<span
            class={{
              bold: run.bold,
              italic: run.italic,
              phonetic: run.phonetic,
            }}
            lang={run.phonetic ? "und-fonipa" : undefined}
            style:color={run.colour && readableColour(run.colour, ground)}
          >
            {run.text}
          </span>{/each}
      </p>
    {:else}
      <svelte:element this={block.ordered ? "ol" : "ul"} class="list">
        {#each block.items as item (item)}
          <li>{@render drawn(item)}</li>
        {/each}
      </svelte:element>
    {/if}
  {/each}
{/snippet}

{@render drawn(blocks)}

<style>
  p {
    margin: 0;
    /* The line breaks and spaces of the article are those on the screen. */
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .list {
    margin: 0;
    /* Room for a number of two digits, on each of a few levels. */
    padding-inline-start: 1.75rem;
  }

  p:not(:first-child),
  .list:not(:first-child) {
    margin-top: 0.375rem;
  }

  .bold {
    font-weight: 700;
  }

  .italic {
    font-style: italic;
  }

  /* As printed dictionaries set it off, and with the serifs that tell its letters
     apart. */
  .phonetic {
    font-family: serif;
    letter-spacing: 0.02em;
  }
</style>
