import { describeLoggerContract } from "../logger.contract.ts";
import { RecordingLogger } from "./recording-logger.ts";

describeLoggerContract("RecordingLogger", () => {
  const logger = new RecordingLogger();
  return { logger, written: () => logger.entries };
});
