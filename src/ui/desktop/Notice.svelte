<!-- @component One Notice of the stack (ERR-6, ERR-16). -->
<script module lang="ts">
  import type { Notice } from "../../core/notices.ts";

  /** How long a warning is shown in all (ERR-6). */
  const WARNING_MS = 6_000;

  /**
   * How much of that time each warning has left once it has been shown. It is
   * the Notice's own, not the component's: a warning that newer Notices push out
   * loses its component and comes back with another one.
   */
  const timeLeftMs = new WeakMap<Notice, number>();
</script>

<script lang="ts">
  import { actionsOf, CODES, type ActionCall } from "../../core/codes.ts";
  import type { Commands } from "../../core/commands.ts";
  import { t } from "../shared/messages.ts";
  import { reportText } from "../shared/report-text.ts";
  import Button from "./Button.svelte";
  import Icon from "./Icon.svelte";

  let {
    notice,
    commands,
    onclose,
  }: { notice: Notice; commands: Commands; onclose: () => void } = $props();
  const { level } = $derived(CODES[notice.code]);
  const isError = $derived(level === "error");

  let hovered = $state(false);

  // An error stays until it is closed (ERR-6). The time of a warning runs while
  // it is on the screen and the pointer is not over it.
  $effect(() => {
    if (isError || hovered) return;
    const shown = notice;
    const leftMs = timeLeftMs.get(shown) ?? WARNING_MS;
    const startedAt = performance.now();
    const timer = setTimeout(() => onclose(), leftMs);
    return () => {
      clearTimeout(timer);
      timeLeftMs.set(shown, leftMs - (performance.now() - startedAt));
    };
  });

  /** Runs one of the actions, which also closes the Notice (ERR-6). */
  function act(call: ActionCall) {
    commands.run(call);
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
    {#each actionsOf(notice) as call (call.id)}
      <Button onclick={() => act(call)}>{t(`command.${call.id}`)}</Button>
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
