import { describeCharsetDetectorContract } from "../core/charset-detector.contract.ts";
import { createCharsetDetector } from "./charset-detector.ts";

describeCharsetDetectorContract(
  "createCharsetDetector()",
  createCharsetDetector,
);
