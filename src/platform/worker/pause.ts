// How the dictionary Worker lets the calls of the page in during long work
// (ARCH-24).

const { port1, port2 } = new MessageChannel();
port1.start();

/**
 * Resolves in a later task, after the messages of the page that came before. A
 * timer does that too, but takes 4 milliseconds when they follow one another.
 */
export function pause(): Promise<void> {
  return new Promise((resolve) => {
    port1.addEventListener("message", () => resolve(), { once: true });
    port2.postMessage(null);
  });
}
