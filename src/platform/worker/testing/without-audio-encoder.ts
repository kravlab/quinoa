// As `without-video-encoder.ts`, on a device that cannot encode sound.
import "../conversion/conversion-worker.ts";

Reflect.deleteProperty(globalThis, "AudioEncoder");
