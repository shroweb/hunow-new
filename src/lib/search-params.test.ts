import { expect, test } from "bun:test";
import { flag, oneOf, optional, posInt, str } from "./search-params";

test("search params drop anything invalid", () => {
  const v = (s: Record<string, unknown>) =>
    optional({ page: posInt(s.page), sort: oneOf(s.sort, ["az", "za"] as const), gems: flag(s.gems), q: str(s.q) });
  expect(v({ page: 2, sort: "az", gems: true, q: "deep" })).toEqual({ page: 2, sort: "az", gems: true, q: "deep" });
  expect(v({ page: -1, sort: "bad", gems: "nope", q: "" })).toEqual({});
  expect(v({ page: "3" })).toEqual({ page: 3 });
});
