import { expect, test } from "bun:test";
import { eventCardDate } from "./dates";

test("event cards show the end date for runs that have already started", () => {
  const today = "2026-12-04";
  expect(eventCardDate({ startDate: "2026-11-27", endDate: "2027-01-03" }, today)).toEqual({ onNow: true, date: "2027-01-03" });
  expect(eventCardDate({ startDate: "2026-12-04" }, today)).toEqual({ onNow: false, date: "2026-12-04" });
  expect(eventCardDate({ startDate: "2026-12-04", endDate: "2026-12-06" }, today)).toEqual({ onNow: false, date: "2026-12-04" });
  expect(eventCardDate({ startDate: "2026-12-10", endDate: "2026-12-12" }, today)).toEqual({ onNow: false, date: "2026-12-10" });
});
