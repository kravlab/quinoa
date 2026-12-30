import { describeTextDecodingContract } from "../text-decoding.contract.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";

describeTextDecodingContract("FakeTextDecoding", () => new FakeTextDecoding());
