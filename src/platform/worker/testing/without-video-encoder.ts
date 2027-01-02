// Entry of a Worker for the tests that is the conversion Worker on a device that cannot
// encode a picture (D9).
import "../conversion/conversion-worker.ts";

// No message has come yet, so that the Worker never sees it.
Reflect.deleteProperty(globalThis, "VideoEncoder");
