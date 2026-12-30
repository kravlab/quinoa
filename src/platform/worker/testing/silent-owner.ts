// Entry of a Worker for the tests that is the dictionary Worker, but that does its
// work and tells no other tab of the end of a call from the moment on that the page
// asks for it, as if its tab had closed right before each answer. It can also have
// late errors.
import "./late-errors.ts";

const channels = BroadcastChannel.prototype;
const { postMessage } = channels;

const control = new BroadcastChannel("silent-owner");
control.addEventListener("message", () => {
  channels.postMessage = function (message) {
    const isEnd = message?.type === "done";
    // Tells the page of the answer instead.
    postMessage.call(isEnd ? control : this, isEnd ? "kept back" : message);
  };
  postMessage.call(control, "silent");
});
