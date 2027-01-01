import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DownloaderJobFeedback } from "../src/components/downloader-job-feedback";

const idle = {
  stage: null,
  progressPercent: null,
  downloadedBytes: null,
  totalBytes: null,
  etaSeconds: null,
  resolved: null,
  errorCode: null,
  errorText: null,
} as const;

test("a chosen quality alone shows no job panel before the download starts", () => {
  const html = renderToStaticMarkup(
    <DownloaderJobFeedback {...idle} status={null} selectedLabel="720p" />,
  );
  expect(html).toBe("");
});

test("a running job shows its panel with the chosen quality", () => {
  const html = renderToStaticMarkup(
    <DownloaderJobFeedback {...idle} status="running" stage="download" selectedLabel="720p" />,
  );
  expect(html).toContain("720p");
});
