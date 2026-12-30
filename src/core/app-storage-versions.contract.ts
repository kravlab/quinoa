// The part of the AppStorage contract about two versions of the app in several
// tabs (BUILD-14 to BUILD-16).
import { describe, expect, it, vi } from "vitest";
import {
  VIDEO_STATE,
  videoRecord,
  type StartVersions,
} from "./app-storage-harness.contract.ts";
import { NewerDataError } from "./app-storage.ts";

/** Defines these tests; `start` gives a storage per test. */
export function describeVersions(start: StartVersions): void {
  describe("versions of the app", () => {
    it("does not open data that a newer version has opened (BUILD-15)", async () => {
      const { connect, connectNewer } = await start();
      (await connectNewer()).close();

      const error = await connect().catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(NewerDataError);
      // For the log; what it is differs with the platform.
      expect(error).toHaveProperty("cause", expect.any(Error));
    });

    it("tells a connection that a newer version wants the data, and lets it write until it closes (BUILD-14)", async () => {
      const { connect, connectNewer } = await start();
      const onNewerVersion = vi.fn();
      const { videoStates, close } = await connect({ onNewerVersion });

      const opening = connectNewer();
      await vi.waitFor(() => expect(onNewerVersion).toHaveBeenCalled());
      await videoStates.put(videoRecord("v1:a"));
      close();

      const newer = await opening;
      expect(await newer.videoStates.find("v1:a")).toMatchObject({
        key: "v1:a",
        content: VIDEO_STATE,
      });
      expect(onNewerVersion).toHaveBeenCalledTimes(1);
    });

    it("tells the newer version that an open connection blocks it, and opens once that is closed (BUILD-16)", async () => {
      const { connect, connectNewer } = await start();
      const { close } = await connect();
      const onBlocked = vi.fn();
      const opened = vi.fn();

      const opening = connectNewer({ onBlocked }).then(opened);
      await vi.waitFor(() => expect(onBlocked).toHaveBeenCalled());
      expect(opened).not.toHaveBeenCalled();
      close();
      await opening;

      expect(onBlocked).toHaveBeenCalledTimes(1);
    });

    it("is not blocked by a connection that closes when it is told", async () => {
      const { connect, connectNewer } = await start();
      const old = await connect({ onNewerVersion: () => old.close() });
      const onBlocked = vi.fn();

      await connectNewer({ onBlocked });

      expect(onBlocked).not.toHaveBeenCalled();
    });

    it("tells two tabs of one version nothing", async () => {
      const { connect } = await start();
      const events = { onBlocked: vi.fn(), onNewerVersion: vi.fn() };

      await connect(events);
      await connect(events);

      expect(events.onBlocked).not.toHaveBeenCalled();
      expect(events.onNewerVersion).not.toHaveBeenCalled();
    });
  });
}
