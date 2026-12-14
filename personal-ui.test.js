import { test } from "node:test";
import assert from "node:assert/strict";
import { personalPage } from "./personal-ui.js";

const site = "Facebook cá nhân";
const tab = (path, visible) => ({
  url: () => "https://www.facebook.com/" + path,
  evaluate: async () => visible,
});
const context = (...pages) => ({ pages: () => pages });
test("Restored duplicate tabs use the Postly login tab if visibility is ambiguous", async () => {
  for (const visible of [true, false]) {
    const first = tab("old", visible),
      login = tab("new", visible);
    assert.equal(await personalPage(context(first, login), site, login), login);
    await assert.rejects(
      personalPage(context(first, login), site),
      /nhiều tab/,
    );
  }
});
test("Only the selected profile tab is eligible when one tab is visible", async () => {
  const first = tab("first", false),
    active = tab("profile", true);
  assert.equal(await personalPage(context(first, active), site, first), active);
});
test("Login pages and unrelated sites cannot be used as profile tabs", async () => {
  const login = tab("login", true),
    other = { url: () => "https://example.com/" };
  await assert.rejects(
    personalPage(context(login, other), site, login),
    /Không thấy/,
  );
});
