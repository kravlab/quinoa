<!--
@component What About of both UIs shows: the name of the app and the build version
(UI-4), and the licences of the decoder of old video formats with links to its
source (ADR 0005). It scrolls where the UI around it bounds its height.
-->
<script lang="ts">
  import { t } from "../messages.ts";
  import {
    DECODER_SOURCE_FILES,
    DECODER_SOURCE_PATH,
    LICENCE_FILES,
  } from "./licence-files.ts";

  let { buildVersion }: { buildVersion: string } = $props();
</script>

<!-- In a new tab, so that a video that plays goes on. -->
{#snippet link(path: string, text: string)}
  <li><a href={path} target="_blank" rel="noopener">{text}</a></li>
{/snippet}

<div class="content">
  <p class="name">{t("app.name")}</p>
  <!-- Whole and as text, to be copied into a report. -->
  <p>{t("code.build.version", { version: buildVersion })}</p>

  <h3>{t("about.licences")}</h3>
  <p>{t("about.ffmpeg")}</p>
  <p>{t("about.decoded-by")}</p>
  <ul>
    {#each LICENCE_FILES as { path, text } (path)}
      {@render link(path, t(text))}
    {/each}
  </ul>

  <h4>{t("about.decoder-source")}</h4>
  <ul>
    {#each DECODER_SOURCE_FILES as file (file)}
      {@render link(DECODER_SOURCE_PATH + file, file)}
    {/each}
  </ul>
</div>

<style>
  .content {
    display: grid;
    /* A commit hash is one long word: it breaks instead of widening the panel. */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
    min-height: 0;
    padding: 0.75rem;
    overflow-y: auto;
    overflow-wrap: anywhere;
  }

  p,
  h3,
  h4,
  ul {
    margin: 0;
  }

  h3,
  h4 {
    margin-top: 0.75rem;
    font-size: 1rem;
  }

  ul {
    padding: 0;
    list-style: none;
  }

  /* As high as a finger needs where the UI asks for that (UI-11). */
  a {
    display: inline-flex;
    align-items: center;
    min-width: var(--control-size, auto);
    min-height: var(--control-size, 1.75rem);
    color: var(--accent);
    text-underline-offset: 0.2em;
  }

  @media (hover: hover) {
    a:hover {
      color: var(--text);
    }
  }

  .name {
    color: var(--accent);
    font-size: 1.25rem;
    font-weight: 600;
  }
</style>
