// Which attached Android device the smoke suite and the benchmarks run on (QA-15).
import { describe, expect, it } from "vitest";

import { chooseSerial, timeoutScale } from "../../scripts/android-device.ts";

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

describe("timeoutScale", () => {
  it("is the number in QUINOA_ANDROID_TIMEOUT_SCALE", () => {
    expect(timeoutScale({ QUINOA_ANDROID_TIMEOUT_SCALE: "2.5" })).toBe(2.5);
  });

  // A variable declared without a value scales nothing.
  it.each([undefined, ""])("is 1 if the variable is %j", (value) => {
    expect(timeoutScale({ QUINOA_ANDROID_TIMEOUT_SCALE: value })).toBe(1);
  });

  // NaN as a timeout would silently switch the timeouts off.
  it("refuses a value that is no number", () => {
    expect(() => timeoutScale({ QUINOA_ANDROID_TIMEOUT_SCALE: "ten" })).toThrow(
      /QUINOA_ANDROID_TIMEOUT_SCALE.*ten/,
    );
  });

  // To Playwright, a timeout of 0 is no timeout.
  it("refuses zero", () => {
    expect(() => timeoutScale({ QUINOA_ANDROID_TIMEOUT_SCALE: "0" })).toThrow(
      "greater than 0",
    );
  });

  it("refuses a negative number", () => {
    expect(() => timeoutScale({ QUINOA_ANDROID_TIMEOUT_SCALE: "-2" })).toThrow(
      "greater than 0",
    );
  });
});
