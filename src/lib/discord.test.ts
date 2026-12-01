import { expect, test } from "bun:test";
import { buildLeadMessage, plainText } from "./discord.server";

test("submitted text cannot format itself or ping anyone", () => {
  expect(plainText("someone@example.com", 200)).toBe("someone@example.com");
  expect(plainText("[click](x)", 200)).toBe("\\[click\\]\\(x\\)");
  expect(plainText("a".repeat(300), 50)).toHaveLength(50);
});

test("stays inside Discord's limits", () => {
  const fields = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, "x".repeat(5000)]));
  const message = buildLeadMessage({ heading: "Event", title: "t".repeat(400), name: "A", email: "a@example.com", fields });
  const embed = message.embeds[0];
  expect(embed.title.length).toBeLessThanOrEqual(256);
  expect(embed.fields.length).toBeLessThanOrEqual(25);
  expect(embed.fields.every((f) => f.value.length > 0 && f.value.length <= 1024)).toBe(true);
  expect(message.allowed_mentions.parse).toEqual([]);
});
