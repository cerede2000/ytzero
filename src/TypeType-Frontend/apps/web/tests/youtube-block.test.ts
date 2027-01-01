import { expect, test } from "bun:test";
import { ApiError } from "../src/lib/api";
import { resolveStreamErrorMessage } from "../src/lib/stream-error-message";
import { isYoutubeLoginUnavailable, youtubeBlockLink } from "../src/lib/youtube-block";
import { m } from "../src/paraglide/messages.js";

const blocked = (code: string, status: number, loginAvailable: boolean) =>
  new ApiError("refused", status, code, null, null, {
    code,
    restriction: code,
    youtubeUrl: "https://www.youtube.com/watch?v=abc",
    youtubeLoginAvailable: loginAvailable,
  });

test("links a video YouTube refuses to everyone to its YouTube page", () => {
  expect(youtubeBlockLink(blocked("content_unavailable", 404, false))).toBe(
    "https://www.youtube.com/watch?v=abc",
  );
});

test("never links anything but a YouTube watch page, nor a server failure", () => {
  const foreign = new ApiError("refused", 404, "content_unavailable", null, null, {
    youtubeUrl: "https://example.com/watch?v=abc",
  });
  expect(youtubeBlockLink(foreign)).toBeNull();
  expect(youtubeBlockLink(blocked("provider_access_blocked", 503, false))).toBeNull();
  expect(youtubeBlockLink(new Error("x"))).toBeNull();
});

test("says YouTube blocks an age-restricted video when the instance cannot connect Google", () => {
  const error = blocked("age_restricted", 403, false);
  expect(isYoutubeLoginUnavailable(error)).toBe(true);
  expect(resolveStreamErrorMessage(error)).toBe(m.ui_error_age_restricted_blocked());
  expect(resolveStreamErrorMessage(new ApiError("x", 403, "age_restricted"))).toBe(
    m.ui_error_age_restricted(),
  );
});
