import { expect, test } from "bun:test";
import { join } from "node:path";
import { firstLoad, sharedFile } from "../first-load";

const first = firstLoad(join(import.meta.dir, "../src"));
const text = (name: string) => `\0virtual:paraglide/0123abcd/messages/${name}.js`;

test("keeps the texts and icons of the home page in the first load", () => {
  expect(first.messages.has("ui_continue_watching")).toBe(true);
  expect(sharedFile(text("ui_continue_watching"), first)).toBe("messages");
  expect(first.icons.size).toBeGreaterThan(20);
});

test("leaves the texts of other pages out of the first load", () => {
  expect(first.messages.size).toBeLessThan(300);
  expect(sharedFile(text("a_text_of_another_page"), first)).toBe("page-messages");
});

test("finds the file of an icon known by a former name", () => {
  const known = { messages: new Set<string>(), icons: new Set(["triangle-alert"]) };
  const icon = (name: string) => `/node_modules/lucide-react/dist/esm/icons/${name}.mjs`;
  expect(sharedFile(icon("triangle-alert"), known)).toBe("icons");
  expect(sharedFile(icon("zap"), known)).toBe("page-icons");
  expect(sharedFile("/src/components/navbar.tsx", known)).toBeNull();
});
