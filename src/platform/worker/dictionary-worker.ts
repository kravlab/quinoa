// Entry of the dictionary Worker (ARCH-24, DICT-1): it answers the calls of the
// page.
import { Dictionaries } from "./dictionaries.ts";
import type {
  CallName,
  DictionaryCalls,
  Reply,
  Request,
} from "./dictionary-protocol.ts";
import { toErrorData } from "./error-data.ts";
import { reportUncaughtErrors } from "./report-uncaught-errors.ts";
import { SqliteLog } from "./sqlite-log.ts";

const log = new SqliteLog();
const dictionaries = new Dictionaries(log);

/** Sends one message to the page. */
const reply = (message: Reply) => postMessage(message);

/** Does what a call asks for and gives its result. */
function carryOut({
  call,
  name,
  args,
}: Request): Promise<DictionaryCalls[CallName]["result"]> {
  switch (name) {
    case "open":
      return dictionaries.open(args);
    case "import":
      return dictionaries.import(args, (share) =>
        reply({ type: "progress", call, share }),
      );
    case "cancel":
      return dictionaries.cancel(args);
    case "find":
      return dictionaries.find(args);
  }
}

addEventListener("message", async ({ data }: MessageEvent<Request>) => {
  const { call } = data;
  try {
    reply({ type: "done", call, result: await carryOut(data) });
  } catch (cause) {
    reply({ type: "failed", call, error: toErrorData(log.explain(cause)) });
  } finally {
    log.report();
  }
});
// Last: what fails before it means that the Worker did not start.
reportUncaughtErrors();
