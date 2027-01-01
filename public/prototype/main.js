// THROWAWAY PROTOTYPE. Wires the buttons and shows the numbers.
//
// For tests, ?video=vp8&audio=opus keeps to the codecs of these FFmpeg names.
import { Player } from "./player.js";
import { describeChoice, describeInput, fullReport } from "./report.js";
import { measure, watch } from "./trials.js";

const byId = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);

const video = byId("video");
const player = new Player(video, {
  video: query.get("video"),
  audio: query.get("audio"),
});
const errors = [];
let measurement;
let watched;

/** Shows what the page does just now. */
function setStatus(text) {
  byId("status").textContent = text;
}

/** Shows `error`, which the copied results then hold as well. */
function addError(error) {
  const text = error?.stack ?? String(error);
  errors.push(text.startsWith("Error") ? text : `${error?.message}\n${text}`);
  byId("errors").textContent = errors.join("\n\n");
  showReport();
}

function showReport() {
  byId("report").value = fullReport({ player, measurement, watched, errors });
}

/** Allows or forbids the buttons that need a file, or that would disturb. */
function setBusy(busy) {
  for (const control of document.querySelectorAll("[data-needs-video]")) {
    control.disabled = busy || !player.info;
  }
  for (const control of document.querySelectorAll("[data-input]")) {
    control.disabled = busy;
  }
}

/** Marks the pressed one of a group of buttons. */
function press(group, value) {
  for (const button of document.querySelectorAll(`[data-${group}]`)) {
    const isPressed = Number(button.dataset[group]) === value;
    button.setAttribute("aria-pressed", String(isPressed));
  }
}

/** Runs `work` with the buttons locked, and shows what goes wrong. */
async function busyWith(status, work) {
  setBusy(true);
  setStatus(status);
  try {
    await work();
    setStatus("Ready");
  } catch (error) {
    setStatus("Failed, see the errors below");
    addError(error);
  } finally {
    setBusy(false);
    press("speed", video.playbackRate);
    press("scale", player.scale);
    showReport();
  }
}

/** Opens the picked `file`. */
function load(file) {
  return busyWith("Opening", async () => {
    measurement = undefined;
    watched = undefined;
    const speed = video.playbackRate;
    await player.load(file);
    video.playbackRate = speed;
    showNumbers();
  });
}

byId("file").addEventListener("change", ({ target }) => {
  const [file] = target.files;
  if (file) load(file);
});
byId("pick").addEventListener("click", () => byId("file").click());

for (const button of document.querySelectorAll("[data-speed]")) {
  button.addEventListener("click", () => {
    video.playbackRate = Number(button.dataset.speed);
    press("speed", video.playbackRate);
  });
}
for (const button of document.querySelectorAll("[data-scale]")) {
  button.addEventListener("click", () => {
    player.scale = Number(button.dataset.scale);
    press("scale", player.scale);
    player.restart(video.currentTime);
  });
}

byId("measure").addEventListener("click", () =>
  busyWith("Measuring", async () => {
    measurement = await measure(player, setStatus);
  }),
);
byId("watch").addEventListener("click", () =>
  busyWith("Watching", async () => {
    watched = await watch(player, setStatus);
  }),
);

byId("copy").addEventListener("click", async () => {
  showReport();
  try {
    await navigator.clipboard.writeText(byId("report").value);
    byId("copied").textContent = "Copied";
  } catch {
    byId("report").select();
    byId("copied").textContent = "Copy the selected text by hand";
  }
});

/** Shows the live numbers. */
function showNumbers() {
  const { info, choice, progress, stops, frames } = player;
  const set = (id, text) => {
    byId(id).textContent = text;
  };
  set("input", info ? describeInput(info) : "nothing opened");
  set("output", choice ? describeChoice(choice) : "not chosen yet");
  set("position", `${video.currentTime.toFixed(1)} s`);
  set("ahead", `${player.ahead.toFixed(1)} s`);
  const speed = progress && progress.converted / (progress.busy / 1000);
  set("speed", speed ? `${speed.toFixed(2)}x real time` : "-");
  set("stops", `${stops.count} (${stops.seconds.toFixed(1)} s)`);
  set("dropped", `${frames.dropped} of ${frames.total}`);
  set(
    "seek",
    player.lastSeek === undefined ? "-" : `${player.lastSeek.toFixed(2)} s`,
  );
}

player.addEventListener("change", showNumbers);
player.addEventListener("problem", ({ detail }) => addError(detail));
window.addEventListener("error", ({ error, message }) =>
  addError(error ?? new Error(message)),
);
window.addEventListener("unhandledrejection", ({ reason }) => addError(reason));
document.addEventListener("securitypolicyviolation", (event) =>
  addError(
    new Error(`Policy: ${event.violatedDirective} ${event.blockedURI}`),
  ),
);

/** Names what this browser lacks; the page needs all of it. */
function missingFeatures() {
  return ["MediaSource", "VideoEncoder", "AudioEncoder", "WebAssembly"].filter(
    (name) => !(name in window),
  );
}

const missing = missingFeatures();
if (missing.length > 0) {
  addError(new Error(`This browser lacks ${missing.join(", ")}`));
}
setBusy(false);
press("speed", 1);
press("scale", 1);
showReport();
