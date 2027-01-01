import { expect, test } from "bun:test";
import { withDiagnostics } from "../src/lib/api-bug-reports";
import type { BugReportDetail } from "../src/types/bug-report";

const entry = { message: "boom", stack: null, timestamp: 1 };

function stored(context: object): BugReportDetail {
  return { id: "1", context: { route: "/watch", ...context } } as unknown as BugReportDetail;
}

test("fills the lists an old report left out", () => {
  const withoutLogs = withDiagnostics(stored({ apiErrors: [] }));
  expect(withoutLogs.context.crashLogs).toEqual([]);
  const withoutErrors = withDiagnostics(stored({ crashLogs: [entry], apiErrors: null }));
  expect(withoutErrors.context.apiErrors).toEqual([]);
  expect(withoutErrors.context.crashLogs).toEqual([entry]);
  expect(withoutErrors.context.route).toBe("/watch");
});
