// What the composition root imports dynamically, so that a start loads only the
// UI it picked (UI-1).
import { mount } from "svelte";

import Desktop from "./Desktop.svelte";

/**
 * Starts the desktop UI inside `target`. A function, so that the composition
 * root needs to know neither Svelte nor the component. The UI lives as long as
 * the page, hence no handle to unmount it.
 */
export function mountUi(target: Element): void {
  mount(Desktop, { target });
}
