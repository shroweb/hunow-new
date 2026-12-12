import { describe, expect, test } from "bun:test";
import { autoLink } from "./autolink";

const places = [{ name: "The Minerva", path: "/places/the-minerva" }];

describe("autoLink", () => {
  test("links the first mention only", () => {
    expect(autoLink("<p>The Minerva and The Minerva</p>", places)).toBe(
      '<p><a href="/places/the-minerva" class="underline hover:text-accent transition-colors">The Minerva</a> and The Minerva</p>',
    );
  });
  test("never links inside an existing link", () => {
    const html = '<p><a href="https://minerva-hull.co.uk/">The Minerva website</a></p>';
    expect(autoLink(html, places)).toBe(html);
  });
  test("skips a place the story already links to", () => {
    const html = '<p>Visit <a href="/places/the-minerva">the pub</a>. The Minerva is on the pier.</p>';
    expect(autoLink(html, places)).toBe(html);
  });
});
