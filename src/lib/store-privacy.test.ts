import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// The browser-facing store once carried subscriber addresses and drafts. Keep it public-only.
test("page loaders and visitors only receive the public store", () => {
  const source = readFileSync(new URL("./store.functions.ts", import.meta.url), "utf8");
  expect(source).toContain("return publicStore(await getDatabaseStore());");
  expect(source).toContain("store: isAdmin ? store : publicStore(store)");
  expect(source).toContain("newsletter: [],");
  expect(source).toContain("submissions: [],");
});
