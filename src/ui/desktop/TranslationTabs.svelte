<!--
@component The Tabs of the desktop Translation pop-up, and how the lookup of the
chosen one stands (ARCH-17). There is at least one, and the first is chosen at
the start: another click on a Word needs the component anew. The two parts stand
in the flex column of the owner, which bounds their height; the second scrolls.
-->
<script lang="ts">
  import type { Commands } from "../../core/commands.ts";
  import type { PopUpTab } from "../../core/translation/pop-up-tabs.ts";
  import { t } from "../shared/messages.ts";
  import ReportContent from "./ReportContent.svelte";

  let { tabs, commands }: { tabs: readonly PopUpTab[]; commands: Commands } =
    $props();
  const id = $props.id();
  let chosenAt = $state(0);
  const chosen = $derived(tabs[chosenAt]!);
  const lookup = $derived(chosen.lookup);

  /**
   * The Tab that each key goes to, around the ends. With a modifier the arrows
   * are other keys, which seek; Up and Down stay with the volume.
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
        return (chosenAt - 1 + tabs.length) % tabs.length;
      case "ArrowRight":
        return (chosenAt + 1) % tabs.length;
      case "Home":
        return 0;
      case "End":
        return tabs.length - 1;
    }
  }

  /** Chooses the Tab that a key goes to, and moves the focus to it. */
  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    const target = targetOf(event);
    if (target === undefined) return;
    event.preventDefault();
    // The window must not get the key: there Left and Right seek to another Cue,
    // which closes the pop-up (POP-8).
    event.stopPropagation();
    chosenAt = target;
    event.currentTarget
      .querySelectorAll<HTMLElement>('[role="tab"]')
      [target]?.focus();
  }
</script>

<!-- The list is no stop of its own: the focus is on one of its Tabs. -->
<div
  class="tabs"
  role="tablist"
  tabindex="-1"
  aria-label={t("pop-up.tabs")}
  {onkeydown}
>
  {#each tabs as tab, at (tab.id)}
    <button
      type="button"
      role="tab"
      id="{id}-{at}"
      aria-selected={at === chosenAt}
      aria-controls={at === chosenAt ? `${id}-panel` : undefined}
      tabindex={at === chosenAt ? 0 : -1}
      onclick={() => (chosenAt = at)}
    >
      {tab.name}
    </button>
  {/each}
</div>
<!-- It takes the focus for the keys that scroll it. -->
<div
  class="found"
  role="tabpanel"
  id="{id}-panel"
  aria-labelledby="{id}-{chosenAt}"
  tabindex="0"
>
  {#if $lookup.kind === "found"}
    {#each $lookup.articles as article (article)}
      <article>
        <h3>{article.headword}</h3>
        <p>{article.body}</p>
      </article>
    {/each}
  {:else if $lookup.kind === "failed"}
    <div class="failed">
      <ReportContent
        report={$lookup.report}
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

  button {
    max-width: 100%;
    padding: 0.1875rem 0.625rem;
    border: 1px solid var(--line);
    border-radius: 0.375rem;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    /* The name of a dictionary may be one long word. */
    overflow-wrap: anywhere;
    text-align: start;
    cursor: pointer;
  }

  button:hover {
    background: var(--line);
  }

  /* The choice, marked for sight. */
  button[aria-selected="true"] {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--screen);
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

  /* The line breaks of the article are breaks on the screen. */
  article p {
    white-space: pre-wrap;
  }

  .failed {
    display: flex;
    gap: 0.75rem;
  }
</style>
