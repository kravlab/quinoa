// How the tests of the UI find what it shows about the decoder of old formats,
// and the devices they start from.
import { page } from "vitest/browser";

import { FakeConversionDecoder } from "../../../core/testing/fake-conversion-decoder.ts";
import { settingsPanel } from "./settings.ts";

/** What the first start asks in the empty video area. */
export const OFFER =
  "To play videos in old formats such as AVI, MPG or WMV, and sound such as AC-3, Quinoa needs a decoder. It is a download of about 2\u00a0MB.";

/** The question of the first start, while it is shown. */
export const offer = page.getByText(OFFER, { exact: true });

/** The empty video area. */
export const emptyArea = page.getByTestId("empty-area");

/** What the empty video area says about a download, to a screen reader too. */
export const downloadStatus = page.getByTestId("download-status");

/** The part of Settings about the decoder. */
export const decoderPart = settingsPanel.getByRole("group", {
  name: "Old video formats",
  exact: true,
});

/** What that part says about the state of the decoder, to a screen reader too. */
export const decoderStatus = page.getByTestId("decoder-status");

/** The button of that part with this name. */
export const decoderButton = (name: "Download" | "Remove") =>
  decoderPart.getByRole("button", { name, exact: true });

/** The wiring of an app on a device that has not downloaded the decoder. */
export const withoutDecoder = () => ({
  conversionDecoder: new FakeConversionDecoder(),
});
