// Bump with each release that has something to announce: every viewer sees the new notice once.
export const RELEASE_NOTICE = "1.25";
export const RELEASE_NOTES_URL = "https://github.com/TypeType-Video/TypeType/releases";
const SEEN_KEY = "typetype-release-notice";

export function noticeSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === RELEASE_NOTICE;
  } catch {
    return true;
  }
}

export function markNoticeSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, RELEASE_NOTICE);
  } catch {
    return;
  }
}
