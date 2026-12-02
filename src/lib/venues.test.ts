import { expect, test } from "bun:test";
import { isOn, weekendDates } from "./venues";

test("this weekend, whatever the day", () => {
  // Wednesday 2 December 2026 looks ahead to Friday 4th
  expect(weekendDates(new Date("2026-12-02T10:00:00Z"))).toEqual({ friday: "2026-12-04", saturday: "2026-12-05", sunday: "2026-12-06" });
  // On Saturday and Sunday it is the weekend already under way
  expect(weekendDates(new Date("2026-12-05T10:00:00Z")).friday).toBe("2026-12-04");
  expect(weekendDates(new Date("2026-12-06T22:30:00Z")).friday).toBe("2026-12-04");
  // Late on Sunday in Hull is still Sunday
  expect(weekendDates(new Date("2026-06-07T22:30:00Z")).sunday).toBe("2026-06-07");
});

test("multi-day events count on each day", () => {
  const panto = { startDate: "2026-12-10", endDate: "2026-12-31" };
  expect(isOn(panto, "2026-12-12")).toBe(true);
  expect(isOn(panto, "2027-01-01")).toBe(false);
});
