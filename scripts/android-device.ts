// The Android device whose Chrome the smoke suite and the benchmarks run in
// (QA-15, QA-19). They run `adb`, which must be on the PATH.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import {
  _android,
  type AndroidDevice,
  type BrowserContext,
  type BrowserContextOptions,
} from "playwright";

const run = promisify(execFile);

const CHROME = "com.android.chrome";

/**
 * Which of the attached devices to use: the one that QUINOA_ANDROID_SERIAL names,
 * or else the only one. A real device must be named, because launchChrome() deletes
 * what its Chrome has stored.
 */
export function chooseSerial(
  serials: readonly string[],
  env: Record<string, string | undefined> = process.env,
): string {
  const named = env["QUINOA_ANDROID_SERIAL"];
  if (named) {
    if (serials.includes(named)) return named;
    throw new Error(
      `QUINOA_ANDROID_SERIAL names ${named}, which is not attached.`,
    );
  }
  const [only, ...others] = serials;
  if (only === undefined) {
    throw new Error("No Android device is attached and ready for adb.");
  }
  if (others.length > 0) {
    throw new Error(
      `There are several Android devices: ${serials.join(", ")}. Name one in QUINOA_ANDROID_SERIAL.`,
    );
  }
  if (!only.startsWith("emulator-")) {
    throw new Error(
      `${only} is no emulator, and the run deletes everything stored in its Chrome. Name it in QUINOA_ANDROID_SERIAL to allow that.`,
    );
  }
  return only;
}

/**
 * How many times longer than in CI the smoke suite may take, which
 * QUINOA_ANDROID_TIMEOUT_SCALE says.
 */
export function timeoutScale(
  env: Record<string, string | undefined> = process.env,
): number {
  const value = env["QUINOA_ANDROID_TIMEOUT_SCALE"] || "1";
  const scale = Number(value);
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new Error(
      `QUINOA_ANDROID_TIMEOUT_SCALE must be a finite number greater than 0, not ${value}.`,
    );
  }
  return scale;
}

/** Connects to the device that chooseSerial() picks; the caller closes it. */
export async function connectDevice(): Promise<AndroidDevice> {
  // The driver app is only for input outside the browser, which nothing here uses.
  const devices = await _android.devices({ omitDriverInstall: true });
  let chosen: AndroidDevice | undefined;
  try {
    const serial = chooseSerial(devices.map((device) => device.serial()));
    chosen = devices.find((device) => device.serial() === serial);
    return chosen!;
  } finally {
    // An open connection keeps polling its device.
    const unused = devices.filter((device) => device !== chosen);
    await Promise.all(unused.map((device) => device.close()));
  }
}

/** Runs `adb reverse` for the device. */
const reverse = (device: AndroidDevice, ...args: string[]) =>
  run("adb", ["-s", device.serial(), "reverse", ...args]);

/**
 * Makes `port` of this machine the same port of the device's localhost, which is a
 * secure context there: the app needs one.
 */
export async function openTunnel(device: AndroidDevice, port: number) {
  await reverse(device, `tcp:${port}`, `tcp:${port}`);
}

/** Takes the server behind openTunnel() away from the device again. */
export async function closeTunnel(device: AndroidDevice, port: number) {
  await reverse(device, "--remove", `tcp:${port}`);
}

/**
 * Starts Chrome as after its installation, with nothing stored, and returns the one
 * browser context that it has on Android.
 */
export async function launchChrome(
  device: AndroidDevice,
  options: BrowserContextOptions = {},
): Promise<BrowserContext> {
  const cleared = (await device.shell(`pm clear ${CHROME}`)).toString().trim();
  if (cleared !== "Success") {
    throw new Error(`The storage of Chrome was not cleared: ${cleared}`);
  }
  return device.launchBrowser(options);
}
