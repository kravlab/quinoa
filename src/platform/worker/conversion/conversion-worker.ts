// Entry of the conversion Worker: it opens one file, and turns the stretch of it that
// the page asks for into fragments for Media Source Extensions (ADR 0005).
import { toErrorData } from "../error-data.ts";
import { reportUncaughtErrors } from "../report-uncaught-errors.ts";
import type {
  ConversionReply,
  ConversionRequest,
} from "./conversion-messages.ts";
import { Conversion } from "./conversion.ts";
import type { IsPlayable } from "./encoder-choice.ts";
import { FilterTeam } from "./filter-team.ts";
import type { LibAv } from "./libav.ts";
import { loadLibAv } from "./load-libav.ts";
import { OpenRefusal, openSource, type OpenedSource } from "./opened-source.ts";

/** Sends one message to the page. */
const toPage = (reply: ConversionReply, transfer: Transferable[] = []): void =>
  postMessage(reply, transfer);

/** What is needed to convert, once the file is open. */
let ready: { libav: LibAv; source: OpenedSource; team: FilterTeam } | null =
  null;
/** The run that is under way. */
let conversion: Conversion | null = null;
/** The number of the newest run; those before it stop. */
let newest = 0;
/** Settles when the run before has stopped. */
let running: Promise<void> = Promise.resolve();
/** Who waits for the page to tell whether it plays a type. */
const asked = new Map<string, (isPlayable: boolean) => void>();

/** Asks the page whether Media Source Extensions play a type. */
const isPlayable: IsPlayable = (mimeType) =>
  new Promise((resolve) => {
    asked.set(mimeType, resolve);
    toPage({ type: "ask-playable", mimeType });
  });

/** Opens the file, and tells the page of it or why that failed. */
async function open(file: File, defaultAudio: readonly number[]) {
  // They load their libraries while the file is opened.
  const team = new FilterTeam();
  try {
    const libav = await loadLibAv();
    const source = await openSource(libav, file, defaultAudio, isPlayable);
    ready = { libav, source, team };
    toPage({ type: "opened", opened: source.opened });
  } catch (error) {
    const refusal =
      error instanceof OpenRefusal
        ? error
        : new OpenRefusal("unsupported", error);
    const { reason, cause } = refusal;
    toPage({ type: "refused", reason, error: toErrorData(cause) });
  }
}

/** Converts from `from` on until the end, or until a newer run is asked for. */
async function convert(run: number, from: number): Promise<void> {
  if (run !== newest) return;
  if (!ready) throw new Error("No file is open.");
  conversion = new Conversion({
    ...ready,
    from,
    onFragment: (kind, bytes, to, keyframes, start) =>
      toPage({ type: "fragment", run, kind, bytes, to, keyframes, start }, [
        bytes.buffer,
      ]),
  });
  const isDone = await conversion.run();
  if (isDone) toPage({ type: "done", run });
}

/** Starts a run once the one before has stopped. */
function start(run: number, from: number): void {
  newest = run;
  conversion?.cancel();
  running = running.then(async () => {
    try {
      await convert(run, from);
    } catch (error) {
      toPage({ type: "failed", run, error: toErrorData(error) });
    } finally {
      conversion = null;
    }
  });
}

addEventListener("message", ({ data }: MessageEvent<ConversionRequest>) => {
  switch (data.type) {
    case "open":
      void open(data.file, data.defaultAudio);
      break;
    case "playable":
      asked.get(data.mimeType)?.(data.isPlayable);
      asked.delete(data.mimeType);
      break;
    case "convert":
      start(data.run, data.from);
      break;
    case "position":
      conversion?.moveTo(data.time);
      break;
  }
});
// Last: what fails before it means that the Worker did not start.
reportUncaughtErrors();
