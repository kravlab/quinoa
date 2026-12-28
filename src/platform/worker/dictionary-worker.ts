// Entry of the dictionary Worker (ARCH-24, DICT-1): it answers the calls of the
// page, itself or through the Worker of the tab that owns the pool (DICT-2).
import {
  HANDOVER_MS,
  type OpenRequest,
  type Reply,
  type Request,
} from "./dictionary-protocol.ts";
import { toErrorData } from "./error-data.ts";
import { OwnerProxy } from "./owner-proxy.ts";
import { electOwner } from "./pool-election.ts";
import { PoolOwner } from "./pool-owner.ts";
import { tabNames, type TabNames } from "./pool-tabs.ts";
import { reportUncaughtErrors } from "./report-uncaught-errors.ts";
import { holdIfFree } from "./tab-life.ts";

/** What the other tabs know this Worker by. */
const id = crypto.randomUUID();

/** What takes the calls of the page, once it is known. */
let role: PoolOwner | OwnerProxy | null = null;

/** Sends one message to the page. */
const toPage = (reply: Reply) => postMessage(reply);

/** Tells the page that this call failed because of `cause`. */
const fail = ({ call }: Request, cause: unknown) =>
  toPage({ type: "failed", call, error: toErrorData(cause) });

/**
 * Has the pool opened by its owner, which this Worker becomes when there is none.
 * The page does not notice when an owner goes away before it has answered.
 */
async function open(request: OpenRequest): Promise<void> {
  const { args } = request;
  const names = tabNames(args.poolName);
  // Its name is new, so nobody else holds it.
  await holdIfFree(names.lifeLock(id));
  if (await holdIfFree(names.ownerLock)) {
    own(names, request);
    return;
  }
  for (;;) {
    const owner = await electOwner(names);
    if (owner === null) {
      // The one before may free the files later than the lock.
      own(names, { ...request, args: { ...args, waitMs: HANDOVER_MS } });
      return;
    }
    const proxy = new OwnerProxy({ names, id, owner, toPage });
    if (await proxy.open(request)) {
      role = proxy;
      return;
    }
  }
}

/** Opens the pool in this Worker, which holds the lock of the owner. */
function own(names: TabNames, request: OpenRequest): void {
  role = new PoolOwner({ names, id, toPage });
  role.take(request);
}

addEventListener("message", ({ data }: MessageEvent<Request>) => {
  if (data.name === "open") {
    open(data).catch((cause: unknown) => fail(data, cause));
  } else if (role) role.take(data);
  else fail(data, new Error("The dictionary pool is not open."));
});
// Last: what fails before it means that the Worker did not start.
reportUncaughtErrors((error) => {
  // Nothing but the owner runs SQLite, which is what crashes.
  if (role instanceof PoolOwner) role.crash(error);
  else toPage({ type: "crashed", error });
});
