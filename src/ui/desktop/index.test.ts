// The entry the composition root loads by dynamic import (UI-1).
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { mountUi } from "./index.ts";

/** Where the UI goes; removed afterwards, as nothing else unmounts it. */
const target = document.createElement("div");
afterEach(() => target.remove());

describe("mountUi", () => {
  it("mounts the desktop UI into the given element", async () => {
    document.body.append(target);

    mountUi(target);

    const main = page.elementLocator(target).getByRole("main");
    await expect.element(main).toHaveAttribute("data-ui", "desktop");
    await expect.element(main.getByRole("heading")).toHaveTextContent("Quinoa");
  });
});
