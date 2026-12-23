<!-- @component One Notice of the stack (ERR-6, ERR-16). -->
<script lang="ts">
  import { CODES } from "../../core/codes.ts";
  import type { Commands, PlainCommandId } from "../../core/commands.ts";
  import type { Notice } from "../../core/notices.ts";
  import { t } from "../shared/messages.ts";
  import { reportText } from "../shared/report-text.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let {
    notice,
    commands,
    onclose,
  }: { notice: Notice; commands: Commands; onclose: () => void } = $props();
  const { level, actions } = $derived(CODES[notice.code]);
  const isError = $derived(level === "error");

  /**
   * How much longer a warning is shown: 6 s at first, without the time the
   * pointer is over it. It goes down when a timer stops, so it is not state.
   */
  let remainingMs = 6_000;
  let hovered = $state(false);

  // An error stays until it is closed (ERR-6).
  $effect(() => {
    if (isError || hovered) return;
    const startedAt = performance.now();
    const timer = setTimeout(() => onclose(), remainingMs);
    return () => {
      clearTimeout(timer);
      remainingMs -= performance.now() - startedAt;
    };
  });

  /** Runs one of the actions, which also closes the Notice (ERR-6). */
  function act(id: PlainCommandId) {
    commands.run({ id });
    onclose();
  }
</script>

<div
  class="notice"
  role={isError ? "alert" : "status"}
  onpointerenter={() => (hovered = true)}
  onpointerleave={() => (hovered = false)}
>
  <span class={["sign", { error: isError }]}>
    <Icon name={isError ? "error" : "warning"} />
  </span>
  <div class="content">
    <span>{reportText(notice)}</span>
    {#each actions as id (id)}
      <Button onclick={() => act(id)}>{t(`command.${id}`)}</Button>
    {/each}
  </div>
  <Button label={t("notice.close")} onclick={onclose}>
    <Icon name="close" />
  </Button>
</div>

<style>
  .notice {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.5rem 0.5rem 0.5rem 0.875rem;
    /* Sets it off from a dark picture. */
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--panel);
    pointer-events: auto;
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
