// The offer to download the decoder of old video formats, which the app makes
// until it is answered (ADR 0005), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import { FakeConversionDecoder } from "./testing/fake-conversion-decoder.ts";

/** A start of the app on a device without the decoder, once all is read. */
async function start(
  options: ConstructorParameters<typeof AppHarness>[0] = {},
): Promise<AppHarness> {
  const harness = new AppHarness({
    conversionDecoder: new FakeConversionDecoder(),
    ...options,
  });
  await settled();
  return harness;
}

/** Whether the app offers the download now. */
const offered = ({ app }: AppHarness) => read(app.oldFormats.offered);

describe("the offer of the decoder", () => {
  it("is made at a first start without the decoder", async () => {
    const harness = await start();

    expect(offered(harness)).toBe(true);
  });

  it("is not made while the answer could not be remembered", async () => {
    const storage = new FakeAppStorage();
    storage.failOpen(new Error("broken"));

    const harness = await start({ storage });

    expect(offered(harness)).toBe(false);
  });

  it("keeps an answer given before the stored settings are read", async () => {
    const storage = new FakeAppStorage();
    // A record of an earlier visit without an answer.
    const first = await start({ storage });
    first.app.commands.run({ id: "play.toggle-mute" });
    await settled();
    const letGo = storage.holdOpen();
    const harness = await start({
      storage,
      clock: first.clock,
      idGenerator: first.idGenerator,
    });
    expect(offered(harness)).toBe(false);

    harness.app.commands.run({ id: "app.decline-decoder" });
    letGo();
    await settled();

    expect(offered(harness)).toBe(false);
    const later = await start({
      storage,
      clock: first.clock,
      idGenerator: first.idGenerator,
    });
    expect(offered(later)).toBe(false);
  });

  it.each([
    "app.decline-decoder",
    "app.download-decoder",
    "app.download-decoder-and-open",
  ] as const)(
    "is answered by %s, and not made again, also at a later visit",
    async (id) => {
      const storage = new FakeAppStorage();
      const harness = await start({ storage });
      // The state stays "absent", so only the answer ends the offer.
      harness.conversionDecoder.downloads.fail(new Error("offline"));

      harness.app.commands.run({ id });
      await settled();

      expect(offered(harness)).toBe(false);
      const later = await start({
        storage,
        clock: harness.clock,
        idGenerator: harness.idGenerator,
      });
      expect(offered(later)).toBe(false);
    },
  );
});
