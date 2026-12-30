// The IdGenerator of platform in Chrome.
import { describeIdGeneratorContract } from "../core/id-generator.contract.ts";
import { createIdGenerator } from "./random-id-generator.ts";

describeIdGeneratorContract("createIdGenerator", createIdGenerator);
