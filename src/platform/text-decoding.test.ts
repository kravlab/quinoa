import { describeTextDecodingContract } from "../core/text-decoding.contract.ts";
import { createTextDecoding } from "./text-decoding.ts";

describeTextDecodingContract("createTextDecoding()", createTextDecoding);
