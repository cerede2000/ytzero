import { youtubeFetch } from "./youtubeFetch";
import { mentionsDeletedVideo } from "./youtubeLocaleText";

export class PrivateVideoError extends Error {
  readonly code = "PRIVATE_VIDEO";

  constructor(message = "Private video") {
    super(message);
    this.name = "PrivateVideoError";
  }
}

export class DeletedVideoError extends Error {
  readonly code = "DELETED_VIDEO";

  constructor(message = "Video unavailable") {
    super(message);
    this.name = "DeletedVideoError";
  }
}

/**
 * "This video is private", in the languages the pages are asked for.
 *
 * The same trap as the deleted wordings below, and the one that was left in
 * it. A private video answers `LOGIN_REQUIRED: Vidéo privée` on an instance
 * whose requests go out in French, which this did not recognise — so it was
 * not filed as private but returned as a failure, and a failure to read a
 * video is what the refusal quiet counts. Three of them and the instance
 * stopped looking up any video at all: every video a reader opened said
 * YouTube had not answered, on a library where nothing was wrong.
 *
 * Measured on the same private video, one request per language:
 *
 *     en  Private video
 *     fr  Vidéo privée
 *     de  Privates Video
 *     pl  Film prywatny
 */
const PRIVATE_WORDINGS = [
  /\bprivate video\b/i,
  /vid(?:é|e)o priv(?:é|e)e/i,
  /privates video/i,
  /film prywatny/i,
];

export function isPrivateVideoError(error: unknown): boolean {
  if (error instanceof PrivateVideoError) return true;
  return error instanceof Error && PRIVATE_WORDINGS.some((wording) => wording.test(error.message));
}

/**
 * "This video is gone", in the languages the pages are asked for.
 *
 * The watch page answers in whatever language the request asked for, and the
 * requests follow the library's language now — so an English-only test stopped
 * recognising a deleted video the day that changed, and the row was never
 * marked. Measured on the same deleted video, one request per language:
 *
 *     en  Video unavailable
 *     fr  Vidéo non disponible
 *     de  Video nicht verfügbar
 *     pl  Film niedostępny
 *
 * yt-dlp's own wording is not localised, so the English phrasings below still
 * carry the paths that read its stderr rather than a page.
 */
const DELETED_WORDINGS = [
  /\b(?:video unavailable|video (?:has been|was) removed|removed by (?:the )?uploader)\b/i,
  /vid(?:é|e)o non disponible/i,
  /video nicht verf(?:ü|u)gbar/i,
  /film niedost(?:ę|e)pny/i,
];

export function isDeletedVideoError(error: unknown): boolean {
  if (error instanceof DeletedVideoError) return true;
  return error instanceof Error
    && (mentionsDeletedVideo(error.message) || DELETED_WORDINGS.some((wording) => wording.test(error.message)));
}

/** Choose the most authoritative source's verdict: watch page, client, embed. */
export function firstAvailabilityFailure(errors: readonly unknown[]): PrivateVideoError | DeletedVideoError | null {
  for (const error of errors) {
    if (isPrivateVideoError(error)) return new PrivateVideoError();
    if (isDeletedVideoError(error)) return new DeletedVideoError();
  }
  return null;
}

export type VideoOEmbedAvailability = "available" | "unavailable" | "unknown";

export function videoOEmbedAvailabilityFromStatus(status: number): VideoOEmbedAvailability {
  if (status >= 200 && status < 300) return "available";
  if (status === 401 || status === 403 || status === 404) return "unavailable";
  return "unknown";
}

export interface VideoOEmbed {
  availability: VideoOEmbedAvailability;
  /**
   * The uploader's own title, or null when the answer carried none.
   *
   * oEmbed is the one YouTube endpoint that does not translate. Asked with
   * `Accept-Language: en-US`, it still answers "Donnez-moi 15 minutes. Vous ne
   * verrez plus l'argent pareil." — measured on three French videos whose watch
   * pages, asked the same way, answered in English. That makes it the only
   * place a stored title can be corrected from without asking twice.
   */
  title: string | null;
}

export async function fetchVideoOEmbed(
  videoId: string,
  fetchImpl: (input: string, init?: RequestInit) => Promise<Response> = youtubeFetch,
): Promise<VideoOEmbed> {
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const response = await fetchImpl(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
    { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US,en;q=0.9" } },
  );
  if (response.status === 429) throw new Error("YouTube oEmbed availability failed (429)");
  const availability = videoOEmbedAvailabilityFromStatus(response.status);
  if (availability !== "available") {
    await response.body?.cancel().catch(() => {});
    return { availability, title: null };
  }
  const payload = await response.json().catch(() => null) as { title?: unknown } | null;
  const title = typeof payload?.title === "string" ? payload.title.trim() : "";
  return { availability, title: title || null };
}

export async function fetchVideoOEmbedAvailability(
  videoId: string,
  fetchImpl: (input: string, init?: RequestInit) => Promise<Response> = youtubeFetch,
): Promise<VideoOEmbedAvailability> {
  return (await fetchVideoOEmbed(videoId, fetchImpl)).availability;
}
