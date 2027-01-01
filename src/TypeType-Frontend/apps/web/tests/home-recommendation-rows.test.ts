import { expect, test } from "bun:test";
import { seenVideoLabels, visibleHomeRows } from "../src/lib/home-recommendation-rows";

const row = (id: string, reason: string) => ({
  id,
  title: id,
  reason,
  reasonRef: null,
  videoUrls: [id],
});

test("hides the Signals continue row when Continue watching is off", () => {
  const rows = [row("a", "continue"), row("b", "topic"), row("c", "watch_again")];
  expect(visibleHomeRows(rows, true, () => false).map((r) => r.id)).toEqual(["b", "c"]);
  expect(visibleHomeRows(rows, false, () => false).map((r) => r.id)).toEqual(["a", "b", "c"]);
});

test("names the videos already watched for the one grid", () => {
  const rows = [row("a", "continue"), row("b", "topic"), row("c", "watch_again")];
  expect([...seenVideoLabels(rows).keys()]).toEqual(["a", "c"]);
});

test("a finished video leaves the row that resumes it, and only that one", () => {
  const resume = { ...row("a", "continue"), videoUrls: ["done", "half"] };
  const topic = { ...row("b", "topic"), videoUrls: ["done"] };
  const shown = visibleHomeRows([resume, topic], false, (url) => url === "done");
  expect(shown.map((r) => r.videoUrls)).toEqual([["half"], ["done"]]);
});
