<!--
@component Why the open video stopped working, shown over its picture for as long
as the Playback session has the failure (PLAY-19, ERR-4). It is an alert, since
no Notice tells it.
-->
<script lang="ts">
  import { actionsOf } from "../../../core/code-actions.ts";
  import type { Commands } from "../../../core/commands.ts";
  import type { PlaybackSession } from "../../../core/player.ts";
  import Button from "../controls/Button.svelte";
  import Icon from "../controls/Icon.svelte";
  import { t } from "../messages.ts";
  import { reportText } from "../report-text.ts";

  let {
    playbackSession,
    commands,
  }: { playbackSession: PlaybackSession; commands: Commands } = $props();
  const failure = $derived(playbackSession.failure);
</script>

{#if $failure}
  <div class="failure" role="alert">
    <span class="sign"><Icon name="error" /></span>
    <p>{reportText($failure)}</p>
    <div class="actions">
      {#each actionsOf($failure) as call, at (call.id)}
        <!-- The first is the one thing to do here. -->
        <Button primary={at === 0} onclick={() => commands.run(call)}>
          {t(`command.${call.id}`)}
        </Button>
      {/each}
    </div>
  </div>
{/if}

<style>
  /* A card like a Notice, which the picture behind cannot make unreadable, in
     the middle of the room that its layer has left. */
  .failure {
    display: grid;
    flex: none;
    justify-items: center;
    gap: 0.75rem;
    box-sizing: border-box;
    max-width: min(27rem, 100% - 2rem);
    margin: auto;
    padding: 1rem 1.5rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    text-align: center;
    pointer-events: auto;
  }

  .sign {
    color: var(--error);
  }

  p {
    margin: 0;
    text-wrap: balance;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.75rem;
  }
</style>
