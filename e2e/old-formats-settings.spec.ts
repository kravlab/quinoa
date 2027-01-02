// What the user can see and do about the decoder of old video formats beside a
// video: Settings (UI-13), the licences and source in About (UI-4, BUILD-24), and
// what is requested of whom (BUILD-6, BUILD-25). On the production build, whose
// policy the guard watches.
import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

import type { Request } from "@playwright/test";

import { t } from "../src/ui/shared/messages.ts";
import { chooseInAppMenu } from "./fixtures/app-menu.ts";
import { dismiss, playPause } from "./fixtures/controls.ts";
import {
  decoderSetting,
  downloadButton,
  emptyArea,
  offer,
} from "./fixtures/decoder.ts";
import { replaceFileDialog } from "./fixtures/file-dialog.ts";
import {
  CLOCK,
  LOGGED_NEEDS_DECODER,
  oldVideo,
  pickRefused,
} from "./fixtures/old-video.ts";
import { slider, videoTime } from "./fixtures/player.ts";
import { untilAppIsStored } from "./fixtures/service-worker.ts";
import { expect, test } from "./fixtures/test.ts";

test("shows the decoder in Settings, which downloads and removes it, after which an AVI asks for it again", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_NEEDS_DECODER);
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await chooseInAppMenu(page, "Settings");
  const setting = decoderSetting(page);
  await expect(setting).toContainText(t("settings.decoder.absent"));

  await downloadButton(setting).click();

  await expect(setting).toContainText(t("settings.decoder.present"));

  await setting
    .getByRole("button", { name: t("settings.decoder-remove") })
    .click();

  await expect(setting).toContainText(t("settings.decoder.absent"));
  await dismiss(page);
  // Downloading answered the question of the first start for good.
  await expect(offer(page)).toHaveCount(0);
  await pickRefused(page, dialog, oldVideo(CLOCK));
  await expect(page.getByRole("alert")).toContainText(
    t("code.open.needs-decoder", { file: CLOCK }),
  );
});

/** The folder of the repository that holds the files of `path` of the site. */
const inPublic = (path: string) => new URL(`../public${path}`, import.meta.url);

test("links from About to the licences and the source of the decoder, served by the app's own site", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await chooseInAppMenu(page, "About");
  const about = page.getByRole("region", { name: t("about.title") });
  await expect(about).toContainText(t("about.ffmpeg"));
  const paths = await about
    .getByRole("link")
    .evaluateAll((links) => links.map((a) => a.getAttribute("href")!));

  const sources = readdirSync(inPublic("/decoder-source/"));
  expect(sources.filter((name) => /\.tar\.(xz|gz)$/.test(name))).toHaveLength(
    3,
  );
  const lgpl = "/licenses/LGPL-2.1.txt";
  expect(paths.toSorted()).toEqual(
    [
      "/licenses/third-party.txt",
      lgpl,
      ...sources.map((name) => `/decoder-source/${name}`),
    ].toSorted(),
  );
  // Byte for byte the file of the repository, so not index.html in its place.
  for (const path of paths.filter((path) => path !== lgpl)) {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
    // The test server says of a .gz file that gzip is its transfer encoding, so
    // the request unpacks it.
    const isUnpacked =
      path.endsWith(".gz") && response.headers()["content-encoding"] === "gzip";
    const held = readFileSync(inPublic(path));
    const expected = isUnpacked ? gunzipSync(held) : held;
    expect((await response.body()).equals(expected), path).toBe(true);
  }
  // The build takes this one out of an archive, and it opens in a new tab.
  const opened = page.waitForEvent("popup");
  await about.getByRole("link", { name: t("about.lgpl") }).click();
  const text = (await opened).locator("body");
  await expect(text).toContainText("GNU LESSER GENERAL PUBLIC LICENSE");
  await expect(text).toContainText("Version 2.1, February 1999");
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("requests nothing of the decoder before the user asks for it, and everything from its own origin", async ({
    context,
    page,
    guard,
    baseURL,
  }) => {
    guard.allow(LOGGED_NEEDS_DECODER);
    const requests: Request[] = [];
    context.on("request", (request) => requests.push(request));
    /** The requests so far for the three files of the decoder. */
    const ofDecoder = () =>
      requests.filter((r) => new URL(r.url()).pathname.includes("/libav-"));
    const dialog = await replaceFileDialog(page);
    await page.goto("/");
    // The precache of the service worker is then complete.
    await untilAppIsStored(page);
    await pickRefused(page, dialog, oldVideo(CLOCK));
    // The offer of the first start has a "Download" too, which opens nothing.
    await expect(emptyArea(page)).toContainText(
      t("code.open.needs-decoder", { file: CLOCK }),
    );
    await expect(downloadButton(emptyArea(page))).toBeVisible();

    expect(ofDecoder()).toEqual([]);

    await downloadButton(emptyArea(page)).click();

    await expect(slider(page)).toBeVisible();
    await playPause(page);
    await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5);
    // The premise: the list has what is downloaded and what a Worker loads.
    expect(ofDecoder().length).toBeGreaterThanOrEqual(3);
    const elsewhere = requests
      .map((request) => request.url())
      // Neither leaves the browser: the converted video is a blob: URL.
      .filter((url) => !/^(blob|data):/.test(url))
      .filter((url) => new URL(url).origin !== baseURL);
    expect(elsewhere).toEqual([]);
  });
});
