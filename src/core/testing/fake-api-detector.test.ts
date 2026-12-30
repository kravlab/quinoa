import { describeApiDetectorContract } from "../start-check.contract.ts";
import { FakeApiDetector } from "./fake-api-detector.ts";

describeApiDetectorContract("FakeApiDetector", () => new FakeApiDetector());
