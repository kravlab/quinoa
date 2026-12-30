<!--
@component The Tabs of the Translation pop-up, and how the lookup of the
open one stands (ARCH-17). There is at least one. Without a choice of the user, or
once the chosen one has gone, `openTab` is open (POP-10); as the choice is for one
Word, another click on a Word needs the component anew. The two parts stand in the
flex column of the owner, which bounds their height; the second scrolls. As a
`sheet` on a low screen they stand in its grid: the Tabs in the middle of the first
row, the lookup in the second.
-->
<script lang="ts">
  import { tick } from "svelte";

  import type { Commands } from "../../../core/commands.ts";
  import type { PopUpTab } from "../../../core/translation/pop-up-tabs.ts";
  import { articleBlocks } from "../articles/article-blocks.ts";
  import ArticleBlocks from "../articles/ArticleBlocks.svelte";
  import { handFocusOn } from "../focus.ts";
  import { t } from "../messages.ts";
  import { PANEL_COLOUR } from "../panel-colour.ts";
  import ReportContent from "../reports/ReportContent.svelte";
  import type { PanelLayout } from "./layout.ts";
  import TranslationTab from "./TranslationTab.svelte";

  let {
    word,
    tabs,
    openTab,
    commands,
    layout,
  }: {
    /** The clicked Word as written in the Cue. */
    word: string;
    tabs: readonly PopUpTab[];
    /** As `PopUp.openTab` says; for a moment it may name a Tab that is gone. */
    openTab: string | null;
    commands: Commands;
    layout: PanelLayout;
  } = $props();
  const id = $props.id();
  const sheet = $derived(layout === "sheet");
  /** The id of the Tab the user chose last, which may be gone. */
  let chosenId = $state<string>();
  /** The place of the Tab with this id; -1 without one. */
  const placeOf = (id: string | null | undefined) =>
    tabs.findIndex((tab) => tab.id === id);
  /** The place of the open Tab: the chosen one, if it is there. */
  const openAt = $derived(
    [placeOf(chosenId), placeOf(openTab)].find((at) => at >= 0) ?? 0,
  );
  const open = $derived(tabs[openAt]!);
  const lookup = $derived(open.lookup);
  /** What holds the Tabs; undefined until it is on the page. */
  let list = $state<HTMLElement>();
  /** What shows the lookup of the open Tab. */
  let panel = $state<HTMLElement>();
  /** What shows that this lookup has failed; undefined while it has not. */
  let failed = $state<HTMLElement>();

  /** Moves the focus to the Tab at this place, once the page has what changed. */
  async function focusTab(at: number): Promise<void> {
    await tick();
    list?.querySelectorAll<HTMLElement>('[role="tab"]')[at]?.focus();
  }

  // The focus among the Tabs is always on the open one, whether a key, a lookup or
  // a dictionary that has gone made it so: the keys go on from there.
  $effect.pre(() => {
    // Read first, so that the effect follows both.
    const at = tabs.indexOf(open);
    handFocusOn(list, () => void focusTab(at));
  });

  // The buttons of a failed lookup go with it, maybe the one with the focus: a
  // click on "Retry" starts the next lookup.
  $effect.pre(() => {
    // Read, so that the effect follows it.
    void $lookup;
    handFocusOn(failed, () => panel?.focus());
  });

  /**
   * The Tab that each key goes to, around the ends (POP-28). With a modifier the
   * arrows are other keys, which seek; Up and Down stay with the volume.
   */
  function targetOf({
    code,
    ctrlKey,
    altKey,
    metaKey,
    shiftKey,
  }: KeyboardEvent) {
    if (ctrlKey || altKey || metaKey || shiftKey) return undefined;
    switch (code) {
      case "ArrowLeft":
        return (openAt - 1 + tabs.length) % tabs.length;
      case "ArrowRight":
        return (openAt + 1) % tabs.length;
      case "Home":
        return 0;
      case "End":
        return tabs.length - 1;
    }
  }

  /** Chooses the Tab that a key goes to, which the focus follows. */
  function onkeydown(event: KeyboardEvent) {
    const target = targetOf(event);
    if (target === undefined) return;
    event.preventDefault();
    // The window must not get the key: there Left and Right seek to another Cue,
    // which closes the pop-up (POP-8).
    event.stopPropagation();
    chosenId = tabs[target]!.id;
  }
</script>

<!-- The list is no stop of its own: the focus is on one of its Tabs. -->
<div
  class={["tabs", { sheet }]}
  role="tablist"
  tabindex="-1"
  aria-label={t("pop-up.tabs")}
  {onkeydown}
  bind:this={list}
>
  {#each tabs as tab, at (tab.id)}
    <TranslationTab
      {tab}
      id="{id}-{at}"
      panelId="{id}-panel"
      selected={at === openAt}
      {layout}
      onclick={() => (chosenId = tab.id)}
    />
  {/each}
</div>
<!-- It takes the focus for the keys that scroll it. -->
<div
  class={["found", { sheet }]}
  role="tabpanel"
  id="{id}-panel"
  aria-labelledby="{id}-{openAt}"
  tabindex="0"
  bind:this={panel}
>
  {#if $lookup.kind === "found"}
    {#each $lookup.articles as article (article)}
      {const blocks = $derived(article.contents.flatMap(articleBlocks))}
      <article aria-label={article.headword}>
        <!-- An article with nothing to see in it would leave the Tab empty (POP-11). -->
        {#if article.headword !== word || blocks.length === 0}
          <h3>{article.headword}</h3>
        {/if}
        <ArticleBlocks {blocks} ground={PANEL_COLOUR} />
      </article>
    {/each}
  {:else if $lookup.kind === "failed"}
    <div class="failed" bind:this={failed}>
      <ReportContent
        report={$lookup.report}
        {commands}
        onaction={(call) => commands.run(call)}
      />
    </div>
  {:else}
    <p>
      {$lookup.kind === "running"
        ? t("pop-up.looking-up")
        : t("pop-up.not-found")}
    </p>
  {/if}
</div>

<style>
  .tabs {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: 0.375rem;
    /* Two rows and a part of the third, which shows that there is more. */
    max-height: 5.75rem;
    /* Also room for the focus ring, which the scrolling would cut off. */
    padding: 0.25rem 0.75rem 0.5rem;
    overflow-y: auto;
    scroll-padding: 0.25rem;
    border-bottom: 1px solid var(--line);
  }

  .found {
    /* A panel too low for this scrolls as a whole. */
    min-height: 3rem;
    padding: 0.75rem;
    overflow-y: auto;
    overflow-wrap: anywhere;
    box-sizing: border-box;
  }

  /* Inside, since the panel would cut it off outside. */
  .found:focus-visible {
    outline-offset: -2px;
  }

  article + article {
    margin-top: 0.75rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
  }

  h3 {
    margin: 0 0 0.25rem;
    font-size: 1rem;
  }

  p {
    margin: 0;
  }

  .failed {
    display: flex;
    gap: 0.75rem;
  }

  .tabs.sheet {
    /* One row, or tabs of the size of a finger would leave the article no room. */
    flex-wrap: nowrap;
    overflow: auto hidden;
    overscroll-behavior: contain;
    /* As the padding, or the open Tab in sight would scroll the first one. */
    scroll-padding-inline: 0.75rem;
    scrollbar-width: none;
  }

  /* The places in the grid of TranslationPanel, on the same screens. */
  @media (max-height: 30rem) {
    .tabs.sheet {
      grid-area: 1 / 2;
      border-bottom: none;
    }

    .found.sheet {
      grid-area: 2 / 1 / auto / -1;
      border-top: 1px solid var(--line);
    }
  }
</style>
