// The committed video fixtures (QA-24) as the files a user picks.
import { LocalFile } from "../local-file.ts";
import { temporaryDirectory, writeFile } from "./opfs.ts";

/** Where the page can load each fixture from; by path, so none is left out. */
const urls = import.meta.glob<string>("../../../tests/fixtures/video/*", {
  query: "?url",
  import: "default",
  eager: true,
});

/** The name at the end of a fixture's path. */
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** Every fixture there is, sorted by name. */
export const fixtureNames: readonly string[] = Object.keys(urls)
  .map(nameOf)
  .sort();

/** Loads one fixture, with the type the browser gives a file of its name. */
export async function videoFixture(name: string): Promise<LocalFile> {
  const [, url] =
    Object.entries(urls).find(([path]) => nameOf(path) === name) ?? [];
  if (url === undefined) throw new Error(`There is no fixture ${name}.`);
  const content = await (await fetch(url)).blob();
  return new LocalFile(new File([content], name, { type: content.type }));
}

/** One fixture with its bytes changed by `edit`, under its own name and type. */
async function editedFixture(
  name: string,
  edit: (bytes: Uint8Array) => void,
): Promise<LocalFile> {
  const { file } = await videoFixture(name);
  const bytes = new Uint8Array(await file.arrayBuffer());
  edit(bytes);
  return new LocalFile(new File([bytes], name, { type: file.type }));
}

/** A video with its picture track taken out, so that only the sound is left. */
export async function soundOnlyVideo(): Promise<LocalFile> {
  return editedFixture("h264-aac.mp4", (bytes) => {
    // The first track of the fixture is the picture. Readers of an MP4 file skip
    // a box named "free", and nothing in the file moves.
    const track = new TextDecoder("latin1").decode(bytes).indexOf("trak");
    bytes.set(new TextEncoder().encode("free"), track);
  });
}

/**
 * A video whose data turns to zeros most of the way in: its metadata loads, and
 * decoding fails during playback.
 */
export async function damagedVideo(): Promise<LocalFile> {
  // The metadata is at the start of this file, so all that goes is picture and
  // sound.
  return editedFixture("h264-aac.mp4", (bytes) => {
    bytes.fill(0, bytes.length * 0.7);
  });
}

/**
 * A video recorded in the browser. A recorder cannot know how long it will run
 * when it writes the start of the file, so the file does not tell its duration.
 */
export async function endlessVideo(): Promise<LocalFile> {
  const canvas = document.createElement("canvas");
  // Something has to be drawn for the recorder to get a frame.
  const context = canvas.getContext("2d");
  const recorder = new MediaRecorder(canvas.captureStream(), {
    mimeType: "video/webm",
  });
  // Only all pieces together are a file: the recorder cuts them by time, and on a
  // slow machine the first one can end within the header.
  const pieces: Blob[] = [];
  const recording = new Promise<void>((resolve) =>
    recorder.addEventListener("dataavailable", ({ data }) => {
      pieces.push(data);
      // Empty when nothing has been recorded yet.
      if (data.size > 0) resolve();
    }),
  );
  // Comes after the last piece.
  const stopped = new Promise((resolve) =>
    recorder.addEventListener("stop", resolve),
  );
  recorder.start(50);
  const drawing = setInterval(() => context?.fillRect(0, 0, 9, 9), 20);
  await recording;
  clearInterval(drawing);
  recorder.stop();
  await stopped;
  const type = recorder.mimeType;
  return new LocalFile(new File(pieces, "endless.webm", { type }));
}

/** A video that was there when it was picked and is deleted since. */
export async function deletedVideo(): Promise<LocalFile> {
  const { file } = await videoFixture("h264-aac.mp4");
  const directory = await temporaryDirectory();
  const handle = await writeFile(directory, file.name, file);
  const picked = new LocalFile(await handle.getFile());
  await directory.removeEntry(file.name);
  return picked;
}
