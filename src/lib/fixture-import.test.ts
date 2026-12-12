import { expect, test } from "bun:test";
import { fixtureToEvent, upcomingMonths } from "./hull-city.server";

const match = (home: string, away: string, startDateTime: string, extra = {}) => ({
  id: "s-1",
  home: { fullName: home },
  away: { fullName: away },
  startDateTime,
  status: "PreEvent",
  tournament: { name: "Premier League" },
  ...extra,
});

test("home and away matches", () => {
  const home = fixtureToEvent(match("Hull City", "Arsenal", "2027-05-15T14:00:00Z"), "hull-city")!;
  expect(home.title).toBe("Hull City vs Arsenal");
  expect(home.startTime).toBe("15:00"); // British Summer Time
  expect(home.isAway).toBeUndefined();
  const away = fixtureToEvent(match("Arsenal", "Hull City", "2027-01-16T15:00:00Z"), "hull-city")!;
  expect(away.isAway).toBe(true);
  expect(away.address).toBe("");
});

test("a moved match keeps its id", () => {
  const a = fixtureToEvent(match("Hull City", "Arsenal", "2027-01-16T15:00:00Z"), "hull-city")!;
  const b = fixtureToEvent(match("Hull City", "Arsenal", "2027-01-18T20:00:00Z"), "hull-city")!;
  expect(a.id).toBe(b.id);
  expect(a.slug).not.toBe(b.slug);
});

test("clubs are not confused and times are never invented", () => {
  const derby = match("Hull FC", "Hull Kingston Rovers", "2027-03-26T12:30:00Z");
  expect(fixtureToEvent(derby, "hull-fc")!.title).toBe("Hull FC vs Hull KR");
  expect(fixtureToEvent(derby, "hull-kr")!.isAway).toBe(true);
  expect(fixtureToEvent(derby, "hull-city")).toBeNull();
  expect(fixtureToEvent(match("Hull City", "Leeds", "2027-01-16T15:00:00Z", { time: { timeCertainty: false } }), "hull-city")!.startTime).toBe("");
  expect(fixtureToEvent(match("Hull City", "Leeds", "2027-01-16T15:00:00Z", { status: "PostEvent" }), "hull-city")).toBeNull();
});

test("covers a season across the new year", () => {
  expect(upcomingMonths(new Date("2026-12-01T12:00:00Z"), 3)).toEqual(["2026-12", "2027-01", "2027-02"]);
});

test("a midnight kick-off is a placeholder, so the time is left blank", () => {
  const e = fixtureToEvent(match("Hull FC", "Bradford Bulls", "2027-05-28T23:00:00Z"), "hull-fc")!;
  expect(e.startTime).toBe("");
  expect(e.description).toContain("to be confirmed");
});
