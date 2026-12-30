// The list of the rows of the dictionary settings, one per dictionary (DICT-25).
import { expect, it } from "vitest";
import { IMPORTED } from "../testing/picked-dictionaries.ts";
import { createDictionaryList } from "./dictionary-list.ts";

it("finds the row with an id, and none for any other", () => {
  const list = createDictionaryList();
  const two = { id: "2", name: "Two", ...IMPORTED };
  list.set([{ id: "1", name: "One", ...IMPORTED }, two]);

  expect(list.find("2")).toBe(two);
  expect(list.find("3")).toBeUndefined();
});
