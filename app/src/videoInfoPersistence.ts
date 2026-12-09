import { database } from "./database";
import type { VideoInfo } from "./youtube";
import { DIRECT_VIDEO_INFO_UPSERT_SQL } from "./videoUpserts";
import { inferIsShortFromMetadata } from "./shortClassification";

/**
 * Persist metadata obtained directly from the video's player response.
 *
 * `isShort` is passed in rather than worked out here: settling it can cost a
 * request, and this runs on paths that have already paid for one.
 */
export async function persistDirectVideoInfo(info: VideoInfo, isShort: boolean | null = null): Promise<void> {
  await database.prepare(DIRECT_VIDEO_INFO_UPSERT_SQL).run(
    info.videoId,
    info.channelId,
    info.title,
    info.uploaderTitle || (info.titleOriginal ?? info.title),
    info.description,
    info.thumbnail,
    info.publishedAt,
    info.liveStatus,
    info.viewCount,
    info.duration,
    info.embeddable === null ? null : Number(info.embeddable),
    isShort === null ? null : isShort ? 1 : 0,
  );
  if (inferIsShortFromMetadata(info.title, info.duration) === false) {
    await database.prepare("UPDATE videos SET is_short = 0 WHERE video_id = ? AND is_short IS NULL").run(info.videoId);
  }
}
