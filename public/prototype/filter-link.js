// THROWAWAY PROTOTYPE. The first Worker's end of the line to one filter Worker.

/** One filter Worker. It answers every message once, in their order. */
export class FilterLink {
  /**
   * Starts the Worker.
   * @param onAnswer gets every message that `send` gave, once its answer is in
   *   it, and undefined when the Worker has failed: see `error` then
   */
  constructor(onAnswer) {
    this.onAnswer = onAnswer;
    /** The messages that wait for their answers. */
    this.sent = [];
    this.#startWorker();
  }

  #startWorker() {
    this.worker = new Worker("./filter-worker.js", { type: "module" });
    this.worker.onmessage = ({ data }) => this.#receive(data);
    this.worker.onerror = (event) => {
      event.preventDefault();
      this.#fail(`A filter Worker: ${event.message ?? "could not start"}`);
    };
  }

  /** Starts a `run` that gives pictures of `size`. */
  start({ run, size }) {
    this.error = undefined;
    if (!this.worker) this.#startWorker();
    this.send({ type: "start", run, size });
  }

  /**
   * Sends `message`, and gives the record of it. That gets the fields of the
   * answer when it comes, `pictures` among them.
   */
  send(message, transfer = []) {
    const record = { run: message.run };
    this.sent.push(record);
    this.worker?.postMessage(message, transfer);
    return record;
  }

  #receive({ error, ...answer }) {
    this.onAnswer(Object.assign(this.sent.shift(), answer));
    if (error) this.#fail(error);
  }

  /**
   * Gives the Worker up, as its libav.js may be broken; the next run gets a new
   * one.
   */
  #fail(text) {
    // What is on its way from there must not count for the next Worker.
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.terminate();
    this.worker = undefined;
    this.sent.length = 0;
    this.error = new Error(text);
    this.onAnswer();
  }
}
