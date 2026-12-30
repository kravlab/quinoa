<!--
@component The app menu and the button that opens it (UI-9). The menu stands right
above its nearest positioned ancestor, at the right end of that: the area of the
control panel, or the corner of the empty video area.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import type { App } from "../../../core/app.ts";
  import type { CommandCall, Commands } from "../../../core/commands.ts";
  import { read } from "../../../core/observable.ts";
  import { SHARED_BUTTONS } from "../control-commands.ts";
  import { handFocusOn, successorOfFocused } from "../focus.ts";
  import { heightAbovePanel } from "../menu-height.ts";
  import { t } from "../messages.ts";
  import ListButton from "./ListButton.svelte";
  import MenuItem from "./MenuItem.svelte";
  import WhileAvailable from "./WhileAvailable.svelte";

  let {
    openPanel,
    commands,
    coveredTop,
  }: {
    /** `App.openPanel`, the one place that knows whether the menu is open. */
    openPanel: App["openPanel"];
    commands: Commands;
    /** The height of the stack of Notices, which the menu leaves free. */
    coveredTop: number;
  } = $props();
  const open = $derived($openPanel === "menu");

  /**
   * The items of the menu, in their order; each is there while its command is
   * available, as Install is only while the browser offers it (BUILD-19).
   */
  const ITEMS = [
    { text: "command.app.open-file", command: SHARED_BUTTONS.openFile },
    { text: "dictionaries.title", command: SHARED_BUTTONS.dictionarySettings },
    { text: "settings.title", command: SHARED_BUTTONS.settings },
    { text: "command.app.install", command: SHARED_BUTTONS.install },
    { text: "about.title", command: SHARED_BUTTONS.about },
  ] as const;

  /**
   * Closes the menu, as core does not for every command, and runs the command of
   * an item. Nothing is awaited in between: a browser shows the file dialog and
   * the prompt to install only during the click.
   */
  function choose(command: CommandCall, close: () => void) {
    close();
    commands.run(command);
  }

  /** Opens or closes the menu, as its button and its items ask. */
  function onopenchange(next: boolean) {
    commands.run(next ? SHARED_BUTTONS.appMenu : SHARED_BUTTONS.closePanel);
  }

  /** Closes the menu if it is open, and no other panel, which may be by now. */
  function closeMenu() {
    if (read(openPanel) === "menu") onopenchange(false);
  }

  /**
   * Closes the menu once the focus has left both it and its button, as it does
   * with a click outside. When only the window loses the focus, as it does to a
   * dialog of the browser, the element stays the active one and the menu open.
   */
  function onfocusleave(target: EventTarget | null) {
    if (document.activeElement !== target) closeMenu();
  }

  /** What holds the button and its menu. */
  let root: HTMLElement;
  /** The Install item, while it is in the menu. */
  let installItem: HTMLElement | undefined;
  /** Notes the Install item for as long as it is there. */
  function watchInstallItem(element: HTMLElement) {
    installItem = element;
    return () => (installItem = undefined);
  }

  // The browser may withdraw its offer while the item has the focus, which goes to
  // the item after it: lost, it would close the menu.
  const installAvailable = $derived(commands.available("app.install"));
  $effect.pre(() => {
    if ($installAvailable) return;
    handFocusOn(installItem, () =>
      successorOfFocused(root, '[role="menuitem"]')?.focus(),
    );
  });

  /**
   * Closes the menu with a click or a tap outside it that has moved no focus, as
   * a touch may not. One on the button is left to the button, which toggles.
   */
  function onclickcapture({ target }: MouseEvent) {
    if (!(target instanceof Node && root.contains(target))) closeMenu();
  }

  // The menu goes with what holds its button, such as the control panel, and does
  // not come back with it (UI-9).
  onDestroy(closeMenu);
</script>

<!-- Before what is clicked gets it, which may open another panel. -->
<svelte:window {onclickcapture} />

<div
  class="app-menu"
  style:--height-above-panel={heightAbovePanel(coveredTop)}
  bind:this={root}
>
  <ListButton
    {open}
    icon="menu"
    buttonLabel={t("app-menu.title")}
    label={t("app-menu.title")}
    leavesEscape
    {onopenchange}
    {onfocusleave}
  >
    {#snippet children(close)}
      {#each ITEMS as { text, command } (text)}
        <WhileAvailable {commands} id={command.id}>
          <MenuItem
            onclick={() => choose(command, close)}
            {@attach command.id === "app.install" && watchInstallItem}
          >
            {t(text)}
          </MenuItem>
        </WhileAvailable>
      {/each}
    {/snippet}
  </ListButton>
</div>

<style>
  /* Not positioned: the menu is placed by the area around it. */
  .app-menu {
    flex: none;
  }

  /* Lies over the video, and takes no room in the area around its button. */
  .app-menu :global([role="menu"]) {
    position: absolute;
    right: 0.5rem;
    bottom: 100%;
    z-index: 1;
    /* The area may be narrower than the menu. */
    width: max-content;
    /* A low window scrolls the menu instead of cutting it off. */
    max-height: var(--height-above-panel);
    background: var(--panel);
    text-align: start;
  }
</style>
