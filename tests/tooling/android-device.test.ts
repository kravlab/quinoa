// Which attached Android device the smoke suite and the benchmarks run on (QA-15).
import { describe, expect, it } from "vitest";

import { chooseSerial } from "../../scripts/android-device.ts";

describe("chooseSerial", () => {
  it("is the only attached emulator", () => {
    expect(chooseSerial(["emulator-5554"], {})).toBe("emulator-5554");
  });

  it("is the device that QUINOA_ANDROID_SERIAL names, a real one too", () => {
    const attached = ["emulator-5554", "R5CT1234567"];

    expect(
      chooseSerial(attached, { QUINOA_ANDROID_SERIAL: "R5CT1234567" }),
    ).toBe("R5CT1234567");
  });

  it("refuses to run without a device", () => {
    expect(() => chooseSerial([], {})).toThrow("No Android device is attached");
  });

  it("refuses to choose between several devices", () => {
    expect(() => chooseSerial(["emulator-5554", "emulator-5556"], {})).toThrow(
      /several.*emulator-5554, emulator-5556.*QUINOA_ANDROID_SERIAL/,
    );
  });

  it("refuses a named device that is not attached", () => {
    expect(() =>
      chooseSerial(["emulator-5554"], {
        QUINOA_ANDROID_SERIAL: "emulator-5556",
      }),
    ).toThrow("emulator-5556");
  });

  // Every run deletes what the Chrome of the device has stored.
  it("refuses a real device that nobody named", () => {
    expect(() => chooseSerial(["R5CT1234567"], {})).toThrow(
      /R5CT1234567 is no emulator.*QUINOA_ANDROID_SERIAL/,
    );
  });

  // A variable a shell or CI file declares without a value names no device.
  it("ignores an empty QUINOA_ANDROID_SERIAL", () => {
    expect(chooseSerial(["emulator-5554"], { QUINOA_ANDROID_SERIAL: "" })).toBe(
      "emulator-5554",
    );
  });
});
