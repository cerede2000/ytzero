const MEDIA_LINK = /\/media\/[^/?#]+(?:[?#]|$)/;

// The server answers 404 once the address behind a media link has expired: asking again never helps, only a new
// answer for the video does.
export function isDeadMediaLink(url: unknown, status: unknown): boolean {
  return status === 404 && typeof url === "string" && MEDIA_LINK.test(url);
}
